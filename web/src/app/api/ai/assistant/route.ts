import { NextResponse } from "next/server";
import { optionalAuthUser } from "@/lib/auth";
import { runAiAssistant, type AiChatTurn } from "@/lib/aiAssistant";
import { errorResponse } from "@/lib/errors";
import type { AppLang } from "@/lib/types";

function extractClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

export async function POST(req: Request) {
  try {
    const viewer = await optionalAuthUser(req);
    const body = (await req.json()) as {
      message?: string;
      history?: AiChatTurn[];
      citySlug?: string;
      lat?: number;
      lng?: number;
      lang?: AppLang;
    };

    const result = await runAiAssistant({
      ip: extractClientIp(req),
      message: body?.message ?? "",
      history: Array.isArray(body?.history) ? body.history : [],
      citySlug: body?.citySlug,
      lat: typeof body?.lat === "number" ? body.lat : undefined,
      lng: typeof body?.lng === "number" ? body.lng : undefined,
      lang: body?.lang,
      viewer,
    });

    return NextResponse.json(result);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
