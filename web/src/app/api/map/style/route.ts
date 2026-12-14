import { NextResponse } from "next/server";

const GEBETA_STYLE_URLS = {
  standard: "https://tiles.gebeta.app/styles/standard/style.json",
  raster: "https://tiles.gebeta.app/styles/raster/raster.json",
} as const;

const cachedGebetaStyles = new Map<string, Record<string, unknown>>();

function buildCartoFallbackStyle(theme: "light" | "dark") {
  return {
    version: 8,
    name: theme === "dark" ? "OpenStreetMap Dark" : "OpenStreetMap Street",
    sources: {
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        minzoom: 0,
        maxzoom: 19,
        attribution: "© OpenStreetMap contributors",
      },
    },
    layers: [
      {
        id: "osm-basemap",
        type: "raster",
        source: "osm",
        ...(theme === "dark"
          ? {
              paint: {
                "raster-brightness-max": 0.45,
                "raster-saturation": -0.5,
                "raster-contrast": 0.15,
              },
            }
          : {}),
      },
    ],
  };
}

function buildGebetaRasterStyle() {
  return {
    version: 8,
    name: "Gebeta Maps Raster",
    sources: {
      gebeta_raster: {
        type: "raster",
        tiles: ["/api/map/tiles/raster/{z}/{x}/{y}.png"],
        tileSize: 256,
        minzoom: 0,
        maxzoom: 19,
        attribution: "© Gebeta Maps",
      },
    },
    layers: [
      {
        id: "gebeta-raster-layer",
        type: "raster",
        source: "gebeta_raster",
      },
    ],
  };
}

function rewriteGebetaTileUrls(
  style: Record<string, unknown>,
  basePrefix = "",
  theme: "light" | "dark" = "light"
): Record<string, unknown> {
  const sources = style.sources;
  if (!sources || typeof sources !== "object") return style;

  const rewrittenSources: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(sources as Record<string, unknown>)) {
    if (value && typeof value === "object") {
      const src = { ...(value as Record<string, unknown>) };
      if (Array.isArray(src.tiles)) {
        src.tiles = src.tiles.map((tileUrl) =>
          typeof tileUrl === "string"
            ? tileUrl.replace(
                /^https?:\/\/tiles\.gebeta\.app\/tiles\//,
                `${basePrefix}/api/map/tiles/`
              )
            : tileUrl
        );
      }
      rewrittenSources[key] = src;
    } else {
      rewrittenSources[key] = value;
    }
  }

  const layers = Array.isArray(style.layers)
    ? style.layers.map((layer) => {
        if (!layer || typeof layer !== "object") return layer;
        const l = { ...(layer as Record<string, unknown>) };
        const id = typeof l.id === "string" ? l.id : "";
        if (l.type === "symbol") {
          if (typeof l.minzoom === "number") {
            if (id.startsWith("place-")) {
              l.minzoom = Math.min(l.minzoom, 10);
            } else if (id === "highway-name-major") {
              l.minzoom = Math.min(l.minzoom, 12);
            }
          }
          if (id === "place-squares") {
            l.filter = ["==", "class", "square"];
          }
          if (l.layout && typeof l.layout === "object") {
            const layout = { ...(l.layout as Record<string, unknown>) };
            if (Array.isArray(layout["text-font"])) {
              layout["text-font"] = ["JakartaSans"];
            }
            if (
              id === "place-other" ||
              id === "place-squares" ||
              layout["text-field"] === "" ||
              Array.isArray(layout["text-field"])
            ) {
              layout["text-field"] = "{name:latin}";
            }
            if (id === "place-suburb") {
              layout["text-max-width"] = 10;
            }
            l.layout = layout;
          }
          if (id.startsWith("place-") && (!l.paint || typeof l.paint !== "object" || !(l.paint as Record<string, unknown>)["text-color"])) {
            l.paint = {
              ...(l.paint && typeof l.paint === "object" ? (l.paint as Record<string, unknown>) : {}),
              "text-color": theme === "dark" ? "#E2E8F0" : "#1E293B",
              "text-halo-color": theme === "dark" ? "rgba(15, 23, 42, 0.92)" : "rgba(255, 255, 255, 0.92)",
              "text-halo-width": 1.4,
            };
          }
        }
        return l;
      })
    : style.layers;

  return {
    ...style,
    sources: rewrittenSources,
    layers,
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const { searchParams } = url;
  const kind = searchParams.get("kind") === "raster" ? "raster" : "standard";
  const theme = searchParams.get("theme") === "dark" ? "dark" : "light";
  const absolute = searchParams.get("absolute") === "1";
  const proto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || url.host;
  const basePrefix = absolute && host ? `${proto}://${host}` : "";

  const apiKey = process.env.GEBETA_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(buildCartoFallbackStyle(theme), {
      headers: { "Cache-Control": "public, max-age=300" },
    });
  }

  const cacheKey = `${kind}:${theme}:${basePrefix}`;
  try {
    const res = await fetch(GEBETA_STYLE_URLS[kind], {
      signal: AbortSignal.timeout(12000),
      headers: { Accept: "application/json" },
    });

    if (res.ok) {
      const styleJson = (await res.json()) as Record<string, unknown>;
      const rewritten = rewriteGebetaTileUrls(styleJson, basePrefix, theme);
      cachedGebetaStyles.set(cacheKey, rewritten);
      return NextResponse.json(rewritten, {
        headers: { "Cache-Control": "public, max-age=3600" },
      });
    }

    if (kind === "raster" && res.status === 404) {
      const rasterFallback = buildGebetaRasterStyle();
      cachedGebetaStyles.set(cacheKey, rasterFallback);
      return NextResponse.json(rasterFallback, {
        headers: { "Cache-Control": "public, max-age=3600" },
      });
    }
  } catch {
    // Serve last known good Gebeta style before falling back to OSM
  }

  const cached = cachedGebetaStyles.get(cacheKey);
  if (cached) {
    return NextResponse.json(cached, {
      headers: { "Cache-Control": "public, max-age=300" },
    });
  }

  return NextResponse.json(buildCartoFallbackStyle(theme), {
    headers: { "Cache-Control": "no-store" },
  });
}
