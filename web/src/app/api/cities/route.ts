import { NextResponse } from "next/server";
import { ETHIOPIAN_CITIES, findNearestCity, isInsideEthiopia } from "@/lib/cities";
import { errorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const latParam = searchParams.get("lat");
    const lngParam = searchParams.get("lng");

    let nearestCity = null;
    let insideEthiopia: boolean | null = null;

    if (latParam !== null && lngParam !== null) {
      const lat = Number(latParam);
      const lng = Number(lngParam);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        nearestCity = findNearestCity(lat, lng);
        insideEthiopia = isInsideEthiopia(lat, lng);
      }
    }

    return NextResponse.json({
      cities: ETHIOPIAN_CITIES,
      count: ETHIOPIAN_CITIES.length,
      nearestCity,
      insideEthiopia,
    });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
