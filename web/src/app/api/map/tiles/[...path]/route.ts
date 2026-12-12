import { NextResponse } from "next/server";

const LAYER_RE = /^(l[0-9]|raster)$/;
const Z_RE = /^\d{1,2}$/;
const X_RE = /^\d+$/;
const PBF_Y_RE = /^\d+\.pbf$/;
const PNG_Y_RE = /^\d+\.png$/;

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

    const headers = new Headers();
    const isRaster = segments[0] === "raster";
    headers.set(
      "Content-Type",
      upstream.headers.get("content-type") ||
        (isRaster ? "image/png" : "application/x-protobuf")
    );
    const contentEncoding = upstream.headers.get("content-encoding");
    if (contentEncoding) {
      headers.set("Content-Encoding", contentEncoding);
    }
    headers.set("Cache-Control", "public, max-age=86400");

    return new NextResponse(upstream.body, {
      status: 200,
      headers,
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
