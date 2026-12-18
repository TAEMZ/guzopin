import { NextResponse } from "next/server";
import type { RouteGeometryResponse, RouteLegGeometry } from "@/lib/types";

const cache = new Map<string, { data: RouteGeometryResponse; expiresAt: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function fetchOsrmLeg(
  from: [number, number], // [lat, lng]
  to: [number, number] // [lat, lng]
): Promise<RouteLegGeometry | null> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      routes?: {
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: [number, number][] };
      }[];
    };
    const route = json.routes?.[0];
    const coords = route?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      const distanceMeters =
        typeof route?.distance === "number"
          ? Math.round(route.distance)
          : haversineMeters(from[0], from[1], to[0], to[1]);
      return {
        coordinates: coords,
        distanceMeters,
        durationSeconds:
          typeof route?.duration === "number"
            ? Math.round(route.duration)
            : Math.round(distanceMeters / 6.1),
        provider: "osrm",
      };
    }
  } catch {
    // Fall through to straight-line fallback
  }
  return null;
}

async function fetchGebetaLeg(
  from: [number, number], // [lat, lng]
  to: [number, number], // [lat, lng]
  apiKey: string
): Promise<RouteLegGeometry> {
  if (apiKey) {
    try {
      const url = `https://mapapi.gebeta.app/api/v1/route/driving/direction?la1=${from[0]}&lo1=${from[1]}&la2=${to[0]}&lo2=${to[1]}&apiKey=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const json = (await res.json()) as {
          direction?: [number, number][];
          totalDistance?: number;
          timetaken?: number;
        };
        if (Array.isArray(json.direction) && json.direction.length >= 2) {
          // Gebeta returns [lat, lng]; GeoJSON expects [lng, lat]
          const coordinates: [number, number][] = json.direction.map(
            ([lat, lng]) => [lng, lat]
          );
          const distanceMeters =
            typeof json.totalDistance === "number"
              ? Math.round(json.totalDistance)
              : haversineMeters(from[0], from[1], to[0], to[1]);
          return {
            coordinates,
            distanceMeters,
            durationSeconds:
              typeof json.timetaken === "number" && json.timetaken > 0
                ? Math.round(json.timetaken)
                : Math.round(distanceMeters / 6.1),
            provider: "gebeta",
          };
        }
      }
    } catch {
      // Fall back to OSRM road routing
    }
  }

  const osrmLeg = await fetchOsrmLeg(from, to);
  if (osrmLeg) return osrmLeg;

  const distanceMeters = haversineMeters(from[0], from[1], to[0], to[1]);
  return {
    coordinates: [
      [from[1], from[0]],
      [to[1], to[0]],
    ],
    distanceMeters,
    durationSeconds: Math.round(distanceMeters / 6.1),
    provider: "straight",
  };
}

/**
 * GET /api/routes/geometry?waypoints=lat1,lng1;lat2,lng2;...
 * Returns road-snapped GeoJSON [lng, lat] coordinates per leg via Gebeta Direction API.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawWaypoints = searchParams.get("waypoints")?.trim() || "";
  if (!rawWaypoints) {
    return NextResponse.json(
      { error: "waypoints query parameter is required (lat,lng;lat,lng)" },
      { status: 400 }
    );
  }

  const points: [number, number][] = [];
  for (const part of rawWaypoints.split(";").slice(0, 6)) {
    const [latStr, lngStr] = part.split(",");
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      points.push([lat, lng]);
    }
  }

  if (points.length < 2) {
    return NextResponse.json(
      { error: "At least 2 valid waypoints are required" },
      { status: 400 }
    );
  }

  const cacheKey = points.map(([la, lo]) => `${la.toFixed(4)},${lo.toFixed(4)}`).join(";");
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return NextResponse.json(hit.data);
  }

  const apiKey = process.env.GEBETA_API_KEY?.trim() || "";
  const legPromises: Promise<RouteLegGeometry>[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    legPromises.push(fetchGebetaLeg(points[i], points[i + 1], apiKey));
  }

  const legs = await Promise.all(legPromises);
  const totalDistanceMeters = legs.reduce((s, l) => s + l.distanceMeters, 0);
  const totalDurationSeconds = legs.reduce(
    (s, l) => s + (l.durationSeconds ?? 0),
    0
  );
  const data: RouteGeometryResponse = {
    legs,
    totalDistanceMeters,
    totalDurationSeconds,
  };

  if (legs.every((l) => l.provider !== "straight")) {
    cache.set(cacheKey, { data, expiresAt: Date.now() + CACHE_TTL_MS });
  }
  return NextResponse.json(data);
}
