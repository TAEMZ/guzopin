import { Db } from "mongodb";
import { getDb } from "./mongodb";
import { ETHIOPIAN_CITIES, getCityByNameOrSlug } from "./cities";
import { GeocodeResult, normalizePlaceKey } from "./types";

interface GeocodeCacheDoc {
  queryKey: string;
  provider: "gebeta" | "osm" | "local";
  results: GeocodeResult[];
  createdAt: Date;
  expireAt: Date;
}

interface ApiQuotaDoc {
  _id: string;
  count: number;
  expireAt: Date;
}

export interface EthiopianHub {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  aliases: string[];
}

export const ETHIOPIAN_HUBS: EthiopianHub[] = [
  {
    name: "Megenagna",
    displayName: "Megenagna (መገናኛ), Addis Ababa",
    lat: 9.0205,
    lng: 38.8024,
    aliases: ["megenagna", "መገናኛ"],
  },
  {
    name: "Bole",
    displayName: "Bole Medhanialem (ቦሌ), Addis Ababa",
    lat: 8.9974,
    lng: 38.7868,
    aliases: ["bole", "bole medhanialem", "bole airport", "ቦሌ"],
  },
  {
    name: "Piassa",
    displayName: "Piassa (ፒያሳ), Addis Ababa",
    lat: 9.0331,
    lng: 38.7501,
    aliases: ["piassa", "piazza", "ፒያሳ"],
  },
  {
    name: "Mexico",
    displayName: "Mexico Square (ሜክሲኮ), Addis Ababa",
    lat: 9.0103,
    lng: 38.7445,
    aliases: ["mexico", "mexico square", "ሜክሲኮ"],
  },
  {
    name: "4 Kilo",
    displayName: "4 Kilo / Arat Kilo (አራት ኪሎ), Addis Ababa",
    lat: 9.0358,
    lng: 38.7636,
    aliases: ["4 kilo", "arat kilo", "4kilo", "አራት ኪሎ"],
  },
  {
    name: "Tor Hailoch",
    displayName: "Tor Hailoch (ጦር ኃይሎች), Addis Ababa",
    lat: 9.0076,
    lng: 38.7165,
    aliases: ["tor hailoch", "torhayloch", "ጦር ኃይሎች"],
  },
  {
    name: "CMC",
    displayName: "CMC Michael (ሲኤምሲ), Addis Ababa",
    lat: 9.0243,
    lng: 38.8434,
    aliases: ["cmc", "cmc michael", "ሲኤምሲ"],
  },
  {
    name: "Kaliti",
    displayName: "Kaliti (ቃሊቲ), Addis Ababa",
    lat: 8.9265,
    lng: 38.7712,
    aliases: ["kaliti", "kality", "ቃሊቲ"],
  },
  {
    name: "Sarbet",
    displayName: "Sarbet (ሳርቤት), Addis Ababa",
    lat: 8.9956,
    lng: 38.7385,
    aliases: ["sarbet", "sar bet", "ሳርቤት"],
  },
  {
    name: "Kazanchis",
    displayName: "Kazanchis (ካዛንቺስ), Addis Ababa",
    lat: 9.0167,
    lng: 38.7689,
    aliases: ["kazanchis", "kasanchis", "ካዛንቺስ"],
  },
  {
    name: "Gotera",
    displayName: "Gotera Interchange (ጎተራ), Addis Ababa",
    lat: 8.9852,
    lng: 38.7589,
    aliases: ["gotera", "ጎተራ"],
  },
  {
    name: "Jemo",
    displayName: "Jemo (ጀሞ), Addis Ababa",
    lat: 8.9602,
    lng: 38.7128,
    aliases: ["jemo", "jemo 1", "ጀሞ"],
  },
  {
    name: "Ayat",
    displayName: "Ayat Condominium (አያት), Addis Ababa",
    lat: 9.0268,
    lng: 38.8672,
    aliases: ["ayat", "አያት"],
  },
  {
    name: "Lebu",
    displayName: "Lebu Mebrat Hail (ለቡ), Addis Ababa",
    lat: 8.9522,
    lng: 38.7285,
    aliases: ["lebu", "ለቡ"],
  },
];

const GEBETA_DAILY_LIMIT = 1400;
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;

async function tryAcquireGebetaQuota(db: Db): Promise<boolean> {
  const today = new Date().toISOString().slice(0, 10);
  const quotaId = `gebeta:${today}`;
  const expireAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  const quotas = db.collection<ApiQuotaDoc>("api_quotas");

  await quotas.updateOne(
    { _id: quotaId },
    { $setOnInsert: { count: 0, expireAt } },
    { upsert: true }
  );

  const acquired = await quotas.findOneAndUpdate(
    { _id: quotaId, count: { $lt: GEBETA_DAILY_LIMIT } },
    { $inc: { count: 1 } },
    { returnDocument: "after" }
  );

  return Boolean(acquired);
}

async function fetchGebeta(q: string, apiKey: string): Promise<GeocodeResult[]> {
  const url = `https://mapapi.gebeta.app/api/v1/route/geocoding?name=${encodeURIComponent(
    q
  )}&apiKey=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    signal: AbortSignal.timeout(4000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return [];

  const data = (await res.json()) as {
    data?: Array<{
      name?: string;
      latitude?: number;
      longitude?: number;
      lat?: number;
      lng?: number;
      lon?: number;
      City?: string;
      city?: string;
    }>;
  };

  if (!Array.isArray(data?.data)) return [];
  return data.data
    .map((item): GeocodeResult | null => {
      const lat = item.latitude ?? item.lat;
      const lng = item.longitude ?? item.lng ?? item.lon;
      if (
        typeof lat !== "number" ||
        !Number.isFinite(lat) ||
        typeof lng !== "number" ||
        !Number.isFinite(lng)
      ) {
        return null;
      }
      const name = item.name?.trim() || q;
      const city = (item.City ?? item.city)?.trim();
      return {
        name,
        displayName: city ? `${name}, ${city}` : name,
        lat,
        lng,
        provider: "gebeta" as const,
      };
    })
    .filter((r): r is GeocodeResult => r !== null)
    .slice(0, 6);
}

async function fetchOsmNominatim(q: string): Promise<GeocodeResult[]> {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
    q
  )}&countrycodes=et&format=jsonv2&limit=6`;

  const res = await fetch(url, {
    signal: AbortSignal.timeout(4000),
    headers: {
      "User-Agent": "GuzoPin/1.0 (https://guzopin.app; transit-community)",
      Accept: "application/json",
    },
  });
  if (!res.ok) return [];

  const items = (await res.json()) as Array<{
    name?: string;
    display_name?: string;
    lat?: string;
    lon?: string;
  }>;

  if (!Array.isArray(items)) return [];
  return items
    .map((item): GeocodeResult | null => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const shortName =
        item.name?.trim() ||
        item.display_name?.split(",")[0]?.trim() ||
        q;
      return {
        name: shortName,
        displayName: item.display_name || shortName,
        lat,
        lng,
        provider: "osm" as const,
      };
    })
    .filter((r): r is GeocodeResult => r !== null);
}

async function searchLocalFallback(db: Db, q: string): Promise<GeocodeResult[]> {
  const needle = normalizePlaceKey(q);
  const results: GeocodeResult[] = [];
  const seen = new Set<string>();

  for (const hub of ETHIOPIAN_HUBS) {
    const matches =
      normalizePlaceKey(hub.name).includes(needle) ||
      hub.aliases.some((alias) => normalizePlaceKey(alias).includes(needle) || needle.includes(normalizePlaceKey(alias)));

    if (matches) {
      seen.add(hub.name.toLowerCase());
      results.push({
        name: hub.name,
        displayName: hub.displayName,
        lat: hub.lat,
        lng: hub.lng,
        provider: "local",
      });
    }
  }

  for (const city of ETHIOPIAN_CITIES) {
    const cityKey = normalizePlaceKey(city.name);
    if (cityKey.includes(needle) || city.nameAm.includes(q.trim())) {
      const key = city.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          name: city.name,
          displayName: `${city.name} (${city.nameAm}), ${city.region}`,
          lat: city.center.lat,
          lng: city.center.lng,
          provider: "local",
        });
      }
    }
    for (const hub of city.hubs) {
      const hubKey = normalizePlaceKey(hub.name);
      if (hubKey.includes(needle) || hub.nameAm.includes(q.trim())) {
        const key = hub.name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            name: hub.name,
            displayName: `${hub.name} (${hub.nameAm}), ${city.name}`,
            lat: hub.lat,
            lng: hub.lng,
            provider: "local",
          });
        }
      }
    }
  }

  // Also search local pins for matching place names or landmarks
  if (needle.length >= 2) {
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    const now = new Date();
    const pinMatches = await db
      .collection("pins")
      .find(
        {
          $and: [
            {
              $or: [
                { fromPlace: regex },
                { toPlace: regex },
                { landmark: regex },
                { searchTokens: regex },
              ],
            },
            {
              $or: [{ expireAt: { $exists: false } }, { expireAt: { $gt: now } }],
            },
            { score: { $gt: -5 } },
            { status: { $ne: "hidden" } },
          ],
        },
        { limit: 6 }
      )
      .toArray();

    for (const pin of pinMatches) {
      const coords = pin.location?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const name = String(pin.landmark || pin.fromPlace);
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        name,
        displayName: `${pin.fromPlace} -> ${pin.toPlace} (${pin.landmark})`,
        lat: Number(coords[1]),
        lng: Number(coords[0]),
        provider: "local",
      });
    }
  }

  return results.slice(0, 8);
}

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function geocodeQuery(
  q: string,
  citySlugOrName?: string
): Promise<GeocodeResult[]> {
  const queryKeyBase = normalizePlaceKey(q);
  if (!queryKeyBase) return [];

  const cityObj = citySlugOrName ? getCityByNameOrSlug(citySlugOrName) : undefined;
  const queryKey = cityObj ? `${cityObj.slug}:${queryKeyBase}` : queryKeyBase;
  const searchQuery =
    cityObj && !queryKeyBase.includes(normalizePlaceKey(cityObj.name))
      ? `${q.trim()} ${cityObj.name}`
      : q.trim();

  const db = await getDb();
  const cache = db.collection<GeocodeCacheDoc>("geocode_cache");
  const now = new Date();

  const cached = await cache.findOne({
    queryKey,
    expireAt: { $gt: now },
  });
  if (cached) {
    return cached.results;
  }

  let results: GeocodeResult[] = [];
  let provider: "gebeta" | "osm" | "local" = "local";

  const gebetaKey = process.env.GEBETA_API_KEY?.trim();
  if (gebetaKey) {
    try {
      const hasQuota = await tryAcquireGebetaQuota(db);
      if (hasQuota) {
        results = await fetchGebeta(searchQuery, gebetaKey);
        if (results.length === 0 && searchQuery !== q.trim()) {
          results = await fetchGebeta(q.trim(), gebetaKey);
        }
        if (results.length > 0) provider = "gebeta";
      }
    } catch {
      // Fall through to OSM Nominatim
    }
  }

  if (results.length === 0) {
    try {
      results = await fetchOsmNominatim(searchQuery);
      if (results.length > 0) provider = "osm";
    } catch {
      // Fall through to local hubs + pins
    }
  }

  if (results.length === 0) {
    results = await searchLocalFallback(db, q);
    provider = "local";
  }

  // Strictly scope results to the active city (<= 45 km) + prepend matching city hubs
  if (cityObj) {
    const cityLat = cityObj.center.lat;
    const cityLng = cityObj.center.lng;
    const scoped = results.filter(
      (r) => haversineKm(cityLat, cityLng, r.lat, r.lng) <= 45
    );
    const hubMatches: GeocodeResult[] = cityObj.hubs
      .filter((h) => {
        const n = normalizePlaceKey(h.name);
        return n.includes(queryKeyBase) || queryKeyBase.includes(n);
      })
      .map((h) => ({
        name: h.name,
        displayName: `${h.name}, ${cityObj.name}`,
        lat: h.lat,
        lng: h.lng,
        provider: "local" as const,
      }));
    const merged: GeocodeResult[] = [];
    const seen = new Set<string>();
    for (const item of [...hubMatches, ...scoped]) {
      const k = normalizePlaceKey(item.name);
      if (!seen.has(k)) {
        seen.add(k);
        merged.push(item);
      }
    }
    results = merged.slice(0, 8);
  }

  if (results.length > 0) {
    const expireAt = new Date(Date.now() + CACHE_TTL_MS);
    await cache.updateOne(
      { queryKey },
      {
        $set: {
          queryKey,
          provider,
          results,
          createdAt: now,
          expireAt,
        },
      },
      { upsert: true }
    );
  }

  return results;
}
