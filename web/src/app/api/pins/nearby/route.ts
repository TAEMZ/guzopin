import { NextResponse } from "next/server";
import { optionalAuthUser } from "@/lib/auth";
import { nearbyPins } from "@/lib/guzopin";
import { errorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const latParam = searchParams.get("lat");
    const lngParam = searchParams.get("lng");
    const lat = latParam !== null ? Number(latParam) : undefined;
    const lng = lngParam !== null ? Number(lngParam) : undefined;
    const city = searchParams.get("city") ?? undefined;
    const citySlug = searchParams.get("citySlug") ?? undefined;
    const radiusParam = searchParams.get("radiusMeters") ?? searchParams.get("radius");
    const radiusMeters = radiusParam !== null ? Number(radiusParam) : undefined;
    const from = searchParams.get("from") ?? undefined;
    const to = searchParams.get("to") ?? undefined;
    const transportType = searchParams.get("transportType") ?? undefined;
    const kind = searchParams.get("kind") ?? undefined;
    const type = searchParams.get("type") ?? undefined;

    const viewer = await optionalAuthUser(req);
    const pins = await nearbyPins({
      lat,
      lng,
      city,
      citySlug,
      radiusMeters,
      from,
      to,
      transportType,
      kind,
      type,
      viewerUsername: viewer?.username,
    });

    return NextResponse.json({ pins, count: pins.length });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
