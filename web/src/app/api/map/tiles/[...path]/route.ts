import { NextResponse } from "next/server";

const LAYER_RE = /^(l[0-9]|raster)$/;
const Z_RE = /^\d{1,2}$/;
const X_RE = /^\d+$/;
const PBF_Y_RE = /^\d+\.pbf$/;
const PNG_Y_RE = /^\d+\.png$/;

type CachedTile = {
  body: ArrayBuffer;
  contentType: string;
  contentEncoding: string | null;
  expiresAt: number;
};

const TILE_CACHE_MAX = 500;
const TILE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const tileCache = new Map<string, CachedTile>();

function getCachedTile(key: string): CachedTile | null {
  const hit = tileCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    tileCache.delete(key);
    return null;
  }
  // Refresh LRU order
  tileCache.delete(key);
  tileCache.set(key, hit);
  return hit;
}

function setCachedTile(key: string, entry: CachedTile): void {
  if (tileCache.size >= TILE_CACHE_MAX) {
    const oldestKey = tileCache.keys().next().value;
    if (oldestKey !== undefined) {
      tileCache.delete(oldestKey);
    }
  }
  tileCache.set(key, entry);
}

function validateTileSegments(segments: string[]): string | null {
  if (segments.length !== 4) return null;
  const [layer, z, x, yFile] = segments;

  if (!LAYER_RE.test(layer)) return null;
  if (!Z_RE.test(z) || Number(z) > 22) return null;
  if (!X_RE.test(x)) return null;

  const isRaster = layer === "raster";
  if (isRaster ? !PNG_Y_RE.test(yFile) : !PBF_Y_RE.test(yFile)) {
    return null;
  }

  return `${layer}/${z}/${x}/${yFile}`;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  const tilePath = validateTileSegments(segments);
  if (!tilePath) {
    return NextResponse.json({ error: "Invalid tile path" }, { status: 400 });
  }

  const apiKey = process.env.GEBETA_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "Map tile service not configured" },
      { status: 503 }
    );
  }

  const cached = getCachedTile(tilePath);
  if (cached) {
    const headers = new Headers();
    headers.set("Content-Type", cached.contentType);
    if (cached.contentEncoding) {
      headers.set("Content-Encoding", cached.contentEncoding);
    }
    headers.set("Cache-Control", "public, max-age=86400");
    return new NextResponse(cached.body, { status: 200, headers });
  }

  try {
    const upstream = await fetch(`https://tiles.gebeta.app/tiles/${tilePath}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15000),
    });

    if (upstream.status === 204) {
      return new NextResponse(null, {
        status: 204,
        headers: { "Cache-Control": "public, max-age=86400" },
      });
    }

    if (!upstream.ok) {
      return new NextResponse(null, { status: upstream.status });
    }

    const isRaster = segments[0] === "raster";
    const contentType =
      upstream.headers.get("content-type") ||
      (isRaster ? "image/png" : "application/x-protobuf");
    const contentEncoding = upstream.headers.get("content-encoding");
    const body = await upstream.arrayBuffer();

    setCachedTile(tilePath, {
      body,
      contentType,
      contentEncoding,
      expiresAt: Date.now() + TILE_CACHE_TTL_MS,
    });

    const headers = new Headers();
    headers.set("Content-Type", contentType);
    if (contentEncoding) {
      headers.set("Content-Encoding", contentEncoding);
    }
    headers.set("Cache-Control", "public, max-age=86400");

    return new NextResponse(body, {
      status: 200,
      headers,
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
