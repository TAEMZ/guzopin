import { NextResponse } from "next/server";

const GEBETA_STYLE_URLS = {
  standard: "https://tiles.gebeta.app/styles/standard/style.json",
  raster: "https://tiles.gebeta.app/styles/standard/raster.json",
} as const;

function buildCartoFallbackStyle(theme: "light" | "dark") {
  const variant = theme === "dark" ? "dark_all" : "light_all";
  return {
    version: 8,
    name: theme === "dark" ? "CartoDB Dark Matter" : "CartoDB Positron",
    sources: {
      carto: {
        type: "raster",
        tiles: [
          `https://a.basemaps.cartocdn.com/${variant}/{z}/{x}/{y}.png`,
          `https://b.basemaps.cartocdn.com/${variant}/{z}/{x}/{y}.png`,
          `https://c.basemaps.cartocdn.com/${variant}/{z}/{x}/{y}.png`,
        ],
        tileSize: 256,
        minzoom: 0,
        maxzoom: 19,
        attribution: "© OpenStreetMap contributors © CARTO",
      },
    },
    layers: [
      {
        id: "carto-basemap",
        type: "raster",
        source: "carto",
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

function rewriteGebetaTileUrls(style: Record<string, unknown>): Record<string, unknown> {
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
                "/api/map/tiles/"
              )
            : tileUrl
        );
      }
      rewrittenSources[key] = src;
    } else {
      rewrittenSources[key] = value;
    }
  }

  return {
    ...style,
    sources: rewrittenSources,
  };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const kind = searchParams.get("kind") === "raster" ? "raster" : "standard";
  const theme = searchParams.get("theme") === "dark" ? "dark" : "light";

  const apiKey = process.env.GEBETA_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(buildCartoFallbackStyle(theme), {
      headers: { "Cache-Control": "public, max-age=300" },
    });
  }

  try {
    const res = await fetch(GEBETA_STYLE_URLS[kind], {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });

    if (res.ok) {
      const styleJson = (await res.json()) as Record<string, unknown>;
      return NextResponse.json(rewriteGebetaTileUrls(styleJson), {
        headers: { "Cache-Control": "public, max-age=3600" },
      });
    }

    if (kind === "raster" && res.status === 404) {
      return NextResponse.json(buildGebetaRasterStyle(), {
        headers: { "Cache-Control": "public, max-age=3600" },
      });
    }
  } catch {
    // Fall through to CartoDB fallback
  }

  return NextResponse.json(buildCartoFallbackStyle(theme), {
    headers: { "Cache-Control": "public, max-age=300" },
  });
}
