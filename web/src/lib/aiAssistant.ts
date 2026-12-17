import { getDb } from "./mongodb";
import { HttpError } from "./errors";
import { getCityByNameOrSlug } from "./cities";
import { geocodeQuery } from "./geocode";
import { createPin, nearbyPins, suggestRoutes } from "./guzopin";
import { resolveUserTrialAndPlan, type UserDoc } from "./auth";
import type { AppLang, PinDTO, TransportType } from "./types";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
export const AI_DAILY_LIMIT_FREE = 10;
export const AI_DAILY_LIMIT_PRO = 50;

export interface AiChatTurn {
  role: "user" | "assistant";
  content: string;
}

export type AiUiAction =
  | {
      type: "show_route";
      from: string;
      to: string;
      legs: PinDTO[];
      directPin?: PinDTO | null;
    }
  | {
      type: "focus_location";
      lat: number;
      lng: number;
      label: string;
      pin?: PinDTO | null;
    }
  | {
      type: "pin_created";
      pin: PinDTO;
    }
  | {
      type: "open_screen";
      screen: "chat" | "notifications" | "profile" | "cities" | "pin_modal" | "auth";
    }
  | {
      type: "switch_city";
      citySlug: string;
      name: string;
    };

interface AiRateLimitDoc {
  key: string;
  username?: string;
  ip?: string;
  day: string;
  count: number;
  updatedAt: Date;
  expireAt: Date;
}

export async function consumeDailyAiQuota(
  username: string,
  plan: "free" | "pro"
): Promise<{ remaining: number; limit: number }> {
  const cleanUser = username.trim().toLowerCase() || "unknown";
  const limit = plan === "pro" ? AI_DAILY_LIMIT_PRO : AI_DAILY_LIMIT_FREE;
  const now = new Date();
  const day = now.toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
  const key = `acct:${cleanUser}:${day}`;

  const db = await getDb();
  const col = db.collection<AiRateLimitDoc>("ai_rate_limits");
  await col.createIndex({ key: 1 }, { unique: true }).catch(() => undefined);
  await col
    .createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 })
    .catch(() => undefined);

  const existing = await col.findOne({ key });
  if (existing && existing.count >= limit) {
    throw new HttpError(
      429,
      `Daily AI limit reached (${limit}/${limit} requests today). Try again tomorrow!`
    );
  }

  const res = await col.findOneAndUpdate(
    { key },
    {
      $inc: { count: 1 },
      $set: {
        username: cleanUser,
        day,
        updatedAt: now,
        expireAt: new Date(now.getTime() + 48 * 60 * 60 * 1000),
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  const count = res?.count ?? 1;
  return {
    remaining: Math.max(0, limit - count),
    limit,
  };
}

const TOOLS = [
  {
    type: "function",
    function: {
      name: "search_route",
      description:
        "Search transit terminals and shortest routes (direct, 2-hop, or 3+ hops) between two places in the active city and show the route on the map.",
      parameters: {
        type: "object",
        properties: {
          from: { type: "string", description: "Origin place or terminal name" },
          to: { type: "string", description: "Destination place or terminal name" },
        },
        required: ["from", "to"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_nearest_terminal",
      description:
        "Find the nearest taxi/bus terminal to the user's GPS location or a named place and pan the map there.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Optional neighborhood or place name to search near",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_pin",
      description:
        "Create a new standing boarding spot pin on the map. ONLY call this once the user has provided fromPlace, toPlace, landmark, and transportType (and ask them for fareMinEtb/fareMaxEtb, queueStatus, and wellLitNight too if not yet given!).",
      parameters: {
        type: "object",
        properties: {
          fromPlace: {
            type: "string",
            description:
              "Short canonical origin place/terminal name ONLY (e.g. 'Stadium', 'Bole', 'Koye'). Do NOT include gates or 'Addis Ababa'.",
          },
          toPlace: {
            type: "string",
            description:
              "Short canonical destination place/terminal name ONLY (e.g. '6 Kilo', 'Megenagna'). Put gate/building details in landmark.",
          },
          landmark: {
            type: "string",
            description: "Exact landmark or waiting spot description at fromPlace",
          },
          transportType: {
            type: "string",
            enum: [
              "minibus",
              "anbessa_bus",
              "sheger_bus",
              "bajaj",
              "lada",
              "light_rail",
              "ride_spot",
              "intercity_bus",
              "ride",
              "feres",
              "yango",
            ],
          },
          fareMinEtb: { type: "number", description: "Minimum fare in ETB (optional)" },
          fareMaxEtb: { type: "number", description: "Maximum fare in ETB (optional)" },
          queueStatus: {
            type: "string",
            enum: ["no_line", "moving", "long_queue", "no_taxis"],
            description: "Optional live queue status",
          },
          wellLitNight: { type: "boolean", description: "Optional: well-lit at night?" },
        },
        required: ["fromPlace", "toPlace", "landmark", "transportType"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "navigate_app",
      description:
        "Open a screen or modal in GuzoPin (chat, notifications, profile, cities, pin_modal).",
      parameters: {
        type: "object",
        properties: {
          screen: {
            type: "string",
            enum: ["chat", "notifications", "profile", "cities", "pin_modal"],
          },
        },
        required: ["screen"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "switch_city",
      description: "Switch the active Ethiopian city on the map.",
      parameters: {
        type: "object",
        properties: {
          city: { type: "string", description: "City name or slug, e.g. Hawassa" },
        },
        required: ["city"],
      },
    },
  },
];

export interface AiToolTrace {
  tool: string;
  summary: string;
}

export async function runAiAssistant(params: {
  ip: string;
  message: string;
  history?: AiChatTurn[];
  citySlug?: string;
  lat?: number;
  lng?: number;
  lang?: AppLang;
  viewer?: UserDoc | null;
}): Promise<{
  reply: string;
  actions: AiUiAction[];
  toolTrace: AiToolTrace[];
  remaining: number;
  limit: number;
}> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new HttpError(503, "AI Navigator is not configured on the server yet.");
  }

  const cleanMessage = params.message?.trim();
  if (!cleanMessage) {
    throw new HttpError(400, "Message is required");
  }

  // Gate AI Navigator with the same 14-day free trial / 1-Year Pro rule as City Chat
  if (!params.viewer) {
    throw new HttpError(
      401,
      "Sign in with a @username to use AI Navigator (14-day free trial or 1-Year Pro)."
    );
  }
  const access = resolveUserTrialAndPlan(params.viewer);
  if (!access.unlocked) {
    throw new HttpError(
      403,
      "14-day free trial ended. Upgrade to 1-Year Pro to unlock AI Navigator.",
      "PRO_REQUIRED"
    );
  }

  const quota = await consumeDailyAiQuota(params.viewer.username, access.plan);
  const city = getCityByNameOrSlug(params.citySlug || "addis-ababa")!;
  const actions: AiUiAction[] = [];
  const toolTrace: AiToolTrace[] = [];

  const systemPrompt = [
    `You are GuzoPin AI Navigator, a concise, helpful Ethiopian transit assistant.`,
    `Active city: ${city.name} (${city.slug}). User language preference: ${params.lang === "am" ? "Amharic" : "English"}.`,
    params.lat !== undefined && params.lng !== undefined
      ? `User GPS coordinates: ${params.lat.toFixed(5)}, ${params.lng.toFixed(5)}.`
      : `User GPS coordinates: unavailable.`,
    params.viewer
      ? `Signed-in user: @${params.viewer.username}.`
      : `User is currently not signed in (if they want to create a pin, ask them to claim a @username first and call navigate_app("profile")).`,
    `Strict Rules:`,
    `1. Use tools to search real routes (search_route), find nearest terminals (find_nearest_terminal), navigate screens (navigate_app), switch cities (switch_city), or create pins (create_pin).`,
    `2. ZERO HALLUCINATION: Only mention routes, stops, landmarks, and fares that appear verbatim in tool results. NEVER invent connections (e.g. never say a Saris bus stops at 4 Kilo unless a tool returned that exact leg). If search_route finds 0 direct and 0 multi-leg routes, clearly say no registered route exists yet in GuzoPin and offer to pin it.`,
    `3. REVERSE LEGS: If a leg has isReverse: true, NEVER say the original pin's destination landmark is the boarding spot! Instead tell the user to board at "from" heading toward "to" (using boardingHint if provided, otherwise noting the exact boarding bay at "from" is not pinned yet).`,
    `4. FORMAT: NEVER use Markdown tables (| ... |). Keep answers very short and clean using bold labels and 2-5 short bullet or numbered lines.`,
    `5. CREATING A PIN: Whenever the user wants to create a pin and any details are missing, ask concisely in a clean numbered list for ALL fields: (1) From place, (2) To place, (3) Exact boarding landmark/waiting spot, (4) Transport type (minibus, anbessa_bus, sheger_bus, bajaj, lada, light_rail, ride, feres, yango, intercity_bus), and (5) Optional fare in ETB + queue status / night lighting.`,
    `6. DATA TRUTH: In GuzoPin, "terminals" and "pins" are the EXACT SAME THING—community-created boarding spots in MongoDB (never invent "official city-registered hubs" or "Addis Ababa Transport Authority" data). On every pin, "locatedAtTerminal" (from) is where the pin sits and "destination" (to) is where that route goes—e.g. from="koye", to="saris" is a Koye boarding spot going to Saris, NOT a Saris terminal.`,
  ].join("\n");

  const messages: Array<Record<string, unknown>> = [
    { role: "system", content: systemPrompt },
    ...(params.history ?? []).slice(-8).map((h) => ({
      role: h.role,
      content: h.content,
    })),
    { role: "user", content: cleanMessage },
  ];

  let finalReply = "";
  for (let step = 0; step < 4; step++) {
    const groqRes = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages,
        tools: TOOLS,
        tool_choice: "auto",
        temperature: 0.2,
        max_tokens: 512,
      }),
    });

    if (!groqRes.ok) {
      const errTxt = await groqRes.text();
      throw new HttpError(
        502,
        `AI provider error (${groqRes.status}): ${errTxt.slice(0, 180)}`
      );
    }

    const data = (await groqRes.json()) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{
            id: string;
            function: { name: string; arguments: string };
          }>;
        };
      }>;
    };

    const assistantMsg = data.choices?.[0]?.message;
    if (!assistantMsg) break;

    const toolCalls = assistantMsg.tool_calls ?? [];
    if (toolCalls.length === 0) {
      finalReply = (assistantMsg.content ?? "").trim();
      break;
    }

    messages.push({
      role: "assistant",
      content: assistantMsg.content ?? null,
      tool_calls: toolCalls,
    });

    for (const tc of toolCalls) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(tc.function.arguments || "{}") as Record<
          string,
          unknown
        >;
      } catch {
        args = {};
      }

      let toolOutput: unknown = { error: "Unknown tool" };
      try {
        if (tc.function.name === "search_route") {
          const from = String(args.from ?? "").trim();
          const to = String(args.to ?? "").trim();
          const sug = await suggestRoutes(
            from,
            to,
            params.viewer?.username,
            city.slug
          );
          const bestMulti = sug.multiLegRoutes?.[0];
          const legs =
            sug.directPins.length > 0
              ? [sug.directPins[0]]
              : bestMulti?.legs ?? [];
          if (legs.length > 0 || from || to) {
            actions.push({
              type: "show_route",
              from,
              to,
              legs,
              directPin: sug.directPins[0] ?? null,
            });
          }
          toolOutput = {
            directCount: sug.directPins.length,
            directSample: sug.directPins.slice(0, 3).map((p) => ({
              from: p.fromPlace,
              to: p.toPlace,
              landmark: p.landmark,
              transport: p.transportType,
              fareMin: p.fareMinEtb,
              fareMax: p.fareMaxEtb,
            })),
            multiLegRoutes: (sug.multiLegRoutes ?? []).slice(0, 3).map((r) => ({
              totalHops: r.totalHops,
              totalDistanceKm: r.totalDistanceKm ?? null,
              hubs: r.hubs,
              fareMin: r.combinedFareMinEtb,
              fareMax: r.combinedFareMaxEtb,
              legs: r.legs.map((l) => ({
                from: l.fromPlace,
                to: l.toPlace,
                isReverse: Boolean(l.isReverse),
                transport: l.transportType,
                boardingLandmark: l.isReverse ? null : l.landmark,
                reverseNote: l.isReverse ? l.landmark : null,
              })),
            })),
          };
        } else if (tc.function.name === "find_nearest_terminal") {
          const q = typeof args.query === "string" ? args.query.trim() : "";
          let targetLat = params.lat ?? city.center.lat;
          let targetLng = params.lng ?? city.center.lng;
          let label = city.name;

          if (q) {
            const geo = await geocodeQuery(q, city.slug);
            if (geo.length > 0) {
              targetLat = geo[0].lat;
              targetLng = geo[0].lng;
              label = geo[0].name;
            }
          }

          const pins = await nearbyPins({
            lat: targetLat,
            lng: targetLng,
            radiusMeters: 8000,
            citySlug: city.slug,
            viewerUsername: params.viewer?.username,
          });
          const bestPin = pins[0] ?? null;
          if (bestPin) {
            actions.push({
              type: "focus_location",
              lat: bestPin.location.coordinates[1],
              lng: bestPin.location.coordinates[0],
              label: `${bestPin.fromPlace} → ${bestPin.toPlace}`,
              pin: bestPin,
            });
          } else {
            actions.push({
              type: "focus_location",
              lat: targetLat,
              lng: targetLng,
              label,
            });
          }
          toolOutput = {
            centerLabel: label,
            nearestPins: pins.slice(0, 3).map((p) => ({
              route: `${p.fromPlace} → ${p.toPlace}`,
              locatedAtTerminal: p.fromPlace,
              destination: p.toPlace,
              boardingLandmark: p.landmark,
              transport: p.transportType,
              distanceMeters: p.distanceMeters ?? null,
              fareMin: p.fareMinEtb,
              fareMax: p.fareMaxEtb,
            })),
          };
        } else if (tc.function.name === "create_pin") {
          if (!params.viewer) {
            actions.push({ type: "open_screen", screen: "auth" });
            toolOutput = {
              error:
                "User is not signed in. Ask them to claim a @username in the Profile dialog first.",
            };
          } else {
            const fromPlace = String(args.fromPlace ?? "").trim();
            const toPlace = String(args.toPlace ?? "").trim();
            const landmark = String(args.landmark ?? "").trim();
            const transportType = String(
              args.transportType ?? "minibus"
            ) as TransportType;

            let pinLat = params.lat ?? city.center.lat;
            let pinLng = params.lng ?? city.center.lng;
            const geo = await geocodeQuery(fromPlace, city.slug);
            if (geo.length > 0) {
              pinLat = geo[0].lat;
              pinLng = geo[0].lng;
            }
            // Snap AI-placed pins onto the nearest drivable road (never inside stadium grass/buildings)
            try {
              const osrmRes = await fetch(
                `https://router.project-osrm.org/nearest/v1/driving/${pinLng},${pinLat}?number=1`,
                { signal: AbortSignal.timeout(2500) }
              );
              if (osrmRes.ok) {
                const osrmData = (await osrmRes.json()) as {
                  code?: string;
                  waypoints?: Array<{ location?: [number, number] }>;
                };
                const loc = osrmData.waypoints?.[0]?.location;
                if (
                  osrmData.code === "Ok" &&
                  Array.isArray(loc) &&
                  loc.length >= 2 &&
                  Number.isFinite(loc[0]) &&
                  Number.isFinite(loc[1])
                ) {
                  pinLng = loc[0];
                  pinLat = loc[1];
                }
              }
            } catch {
              // Keep geocoded coordinates if OSRM is unreachable
            }

            const created = await createPin(params.viewer, {
              kind: "permanent",
              citySlug: city.slug,
              lat: pinLat,
              lng: pinLng,
              fromPlace,
              toPlace,
              landmark,
              transportType,
              fareMinEtb:
                typeof args.fareMinEtb === "number" ? args.fareMinEtb : null,
              fareMaxEtb:
                typeof args.fareMaxEtb === "number" ? args.fareMaxEtb : null,
              queueStatus:
                typeof args.queueStatus === "string"
                  ? (args.queueStatus as "no_line" | "moving" | "long_queue" | "no_taxis")
                  : undefined,
              timeWindows: ["morning", "daytime", "evening"],
              wellLitNight: Boolean(args.wellLitNight),
            });
            actions.push({ type: "pin_created", pin: created });
            toolOutput = {
              created: true,
              pinId: created.id,
              route: `${created.fromPlace} → ${created.toPlace}`,
              landmark: created.landmark,
            };
          }
        } else if (tc.function.name === "navigate_app") {
          const screen = String(args.screen ?? "chat") as
            | "chat"
            | "notifications"
            | "profile"
            | "cities"
            | "pin_modal";
          actions.push({ type: "open_screen", screen });
          toolOutput = { opened: screen };
        } else if (tc.function.name === "switch_city") {
          const requested = String(args.city ?? "").trim();
          const matched = getCityByNameOrSlug(requested);
          if (matched) {
            actions.push({
              type: "switch_city",
              citySlug: matched.slug,
              name: matched.name,
            });
            toolOutput = { switchedTo: matched.name, slug: matched.slug };
          } else {
            toolOutput = { error: `Unknown city: ${requested}` };
          }
        }
      } catch (err) {
        toolOutput = {
          error: err instanceof Error ? err.message : "Tool execution failed",
        };
      }

      console.log(`[AI Tool] ${tc.function.name}`, JSON.stringify(args), "->", JSON.stringify(toolOutput).slice(0, 260));
      toolTrace.push({
        tool: tc.function.name,
        summary: `${tc.function.name}(${Object.entries(args)
          .map(([k, v]) => `${k}=${String(v)}`)
          .join(", ")})`,
      });

      messages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(toolOutput),
      });
    }
  }

  return {
    reply:
      finalReply ||
      (params.lang === "am"
        ? "ጥያቄዎን ተከናውኗል።"
        : "Done! I updated the map for you."),
    actions,
    toolTrace,
    remaining: quota.remaining,
    limit: quota.limit,
  };
}
