import { Filter, ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import { UserDoc, hashDeviceToken, toPublicUser } from "./auth";
import { HttpError } from "./errors";
import { ETHIOPIAN_HUBS } from "./geocode";
import { findNearestCity, getCityByNameOrSlug, getCityBySlug } from "./cities";
import {
  ChatMessageDTO,
  FareEstimateDTO,
  LiveAlertType,
  NotificationDTO,
  PinDTO,
  PinKind,
  PublicUser,
  ReactionType,
  RouteSuggestionResult,
  TimeWindow,
  TransportType,
  UserTier,
  computeUserTier,
  normalizePlaceKey,
} from "./types";

const VALID_TRANSPORT_TYPES: TransportType[] = [
  "minibus",
  "anbessa_bus",
  "sheger_bus",
  "bajaj",
  "lada",
  "light_rail",
  "ride_spot",
  "intercity_bus",
];

const VALID_TIME_WINDOWS: TimeWindow[] = [
  "morning",
  "daytime",
  "evening",
  "late_night",
];

const VALID_ALERT_TYPES: LiveAlertType[] = [
  "long_queue",
  "no_taxis",
  "fast_moving",
  "roadblock_detour",
  "fare_surge",
];

const VALID_REACTION_TYPES: ReactionType[] = ["like", "dislike", "still_here"];

const STALE_PIN_MS = 14 * 24 * 60 * 60 * 1000;
const CHAT_TTL_MS = 24 * 60 * 60 * 1000;
const CHAT_COOLDOWN_MS = 3000;

interface PinDoc {
  _id?: ObjectId;
  kind: PinKind;
  citySlug?: string;
  routeScope?: "intracity" | "intercity";
  parentPinId?: string | null;
  authorUsername: string;
  location: {
    type: "Point";
    coordinates: [number, number];
  };
  fromPlace: string;
  toPlace: string;
  fromKey: string;
  toKey: string;
  searchTokens: string[];
  landmark: string;
  transportType: TransportType;
  fareMinEtb: number | null;
  fareMaxEtb: number | null;
  timeWindows: TimeWindow[];
  lastTaxiTime?: string | null;
  wellLitNight: boolean;
  alertType?: LiveAlertType | null;
  likesCount: number;
  dislikesCount: number;
  score: number;
  status: "active" | "hidden";
  lastConfirmedAt: Date;
  clientRequestId?: string;
  expireAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  distanceMeters?: number;
}

interface ReactionDoc {
  _id?: ObjectId;
  pinId: ObjectId;
  username: string;
  type: ReactionType;
  clientRequestId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface FollowDoc {
  _id?: ObjectId;
  followerUsername: string;
  targetType: "user" | "route";
  targetValue: string;
  createdAt: Date;
}

interface NotificationDoc {
  _id?: ObjectId;
  recipientUsername: string;
  type: "followed_user_pin" | "followed_route_pin" | "pin_confirmed";
  title: string;
  body: string;
  pinId: string;
  fromUsername: string;
  read: boolean;
  createdAt: Date;
  expireAt: Date;
}

interface ChatMessageDoc {
  _id?: ObjectId;
  citySlug: string;
  authorUsername: string;
  authorTier: UserTier;
  message: string;
  pinId?: string | null;
  pinSummary?: string | null;
  createdAt: Date;
  expireAt: Date;
}

interface PushSubscriptionDoc {
  _id?: ObjectId;
  username: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePinInput {
  kind?: PinKind;
  citySlug?: string;
  routeScope?: "intracity" | "intercity";
  parentPinId?: string | null;
  lat: number;
  lng: number;
  fromPlace: string;
  toPlace: string;
  landmark: string;
  transportType: TransportType;
  fareMinEtb?: number | null;
  fareMaxEtb?: number | null;
  timeWindows?: TimeWindow[];
  lastTaxiTime?: string | null;
  wellLitNight?: boolean;
  alertType?: LiveAlertType | null;
  clientRequestId?: string;
}

function buildSearchTokens(
  fromPlace: string,
  toPlace: string,
  landmark: string
): string[] {
  const tokens = new Set<string>();
  const addWords = (val: string) => {
    const norm = normalizePlaceKey(val);
    if (norm) tokens.add(norm);
    for (const part of norm.split(/\s+/)) {
      if (part.length >= 2) tokens.add(part);
    }
  };

  addWords(fromPlace);
  addWords(toPlace);
  addWords(landmark);

  const combined = `${normalizePlaceKey(fromPlace)} ${normalizePlaceKey(
    toPlace
  )} ${normalizePlaceKey(landmark)}`;
  for (const hub of ETHIOPIAN_HUBS) {
    if (
      hub.aliases.some(
        (alias) =>
          combined.includes(normalizePlaceKey(alias)) ||
          combined.includes(normalizePlaceKey(hub.name))
      )
    ) {
      for (const alias of hub.aliases) {
        tokens.add(normalizePlaceKey(alias));
      }
      tokens.add(normalizePlaceKey(hub.name));
    }
  }

  return Array.from(tokens);
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function activePinFilter(now = new Date()): Filter<PinDoc> {
  return {
    $and: [
      { $or: [{ expireAt: { $exists: false } }, { expireAt: { $gt: now } }] },
      { score: { $gt: -5 } },
      { status: { $ne: "hidden" } },
    ],
  };
}

function toPinDTO(
  doc: PinDoc,
  authorMap: Map<string, { trustScore: number; tier: UserTier }>,
  myReaction?: ReactionType | null
): PinDTO {
  const author = authorMap.get(doc.authorUsername) ?? {
    trustScore: 50,
    tier: "New Commuter" as UserTier,
  };

  return {
    id: String(doc._id),
    kind: doc.kind,
    citySlug: doc.citySlug ?? "addis-ababa",
    routeScope:
      doc.routeScope ??
      (doc.transportType === "intercity_bus" ? "intercity" : "intracity"),
    parentPinId: doc.parentPinId ?? null,
    authorUsername: doc.authorUsername,
    authorTrustScore: author.trustScore,
    authorTier: author.tier,
    location: doc.location,
    ...(typeof doc.distanceMeters === "number"
      ? { distanceMeters: Math.round(doc.distanceMeters) }
      : {}),
    fromPlace: doc.fromPlace,
    toPlace: doc.toPlace,
    landmark: doc.landmark,
    transportType: doc.transportType,
    fareMinEtb: doc.fareMinEtb ?? null,
    fareMaxEtb: doc.fareMaxEtb ?? null,
    timeWindows: doc.timeWindows ?? ["morning", "daytime", "evening"],
    lastTaxiTime: doc.lastTaxiTime ?? null,
    wellLitNight: Boolean(doc.wellLitNight),
    alertType: doc.alertType ?? null,
    likesCount: doc.likesCount,
    dislikesCount: doc.dislikesCount,
    score: doc.score,
    lastConfirmedAt: doc.lastConfirmedAt.toISOString(),
    expireAt: doc.expireAt ? doc.expireAt.toISOString() : null,
    myReaction: myReaction ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function hydratePins(
  docs: PinDoc[],
  viewerUsername?: string
): Promise<PinDTO[]> {
  if (docs.length === 0) return [];
  const db = await getDb();

  const usernames = Array.from(new Set(docs.map((d) => d.authorUsername)));
  const userDocs = await db
    .collection<UserDoc>("users")
    .find({ username: { $in: usernames } })
    .project<{ username: string; trustScore: number; tier: UserTier }>({
      username: 1,
      trustScore: 1,
      tier: 1,
    })
    .toArray();

  const authorMap = new Map<string, { trustScore: number; tier: UserTier }>();
  for (const u of userDocs) {
    authorMap.set(u.username, {
      trustScore: u.trustScore,
      tier: computeUserTier(u.trustScore),
    });
  }

  const reactionMap = new Map<string, ReactionType>();
  if (viewerUsername) {
    const pinIds = docs
      .map((d) => d._id)
      .filter((id): id is ObjectId => Boolean(id));
    if (pinIds.length > 0) {
      const reactions = await db
        .collection<ReactionDoc>("reactions")
        .find({
          pinId: { $in: pinIds },
          username: viewerUsername,
        })
        .toArray();
      for (const r of reactions) {
        reactionMap.set(String(r.pinId), r.type);
      }
    }
  }

  return docs.map((doc) =>
    toPinDTO(doc, authorMap, reactionMap.get(String(doc._id)) ?? null)
  );
}

let seedPromise: Promise<void> | null = null;

interface SeedPinInput {
  kind: PinKind;
  citySlug: string;
  routeScope?: "intracity" | "intercity";
  authorUsername: string;
  lat: number;
  lng: number;
  fromPlace: string;
  toPlace: string;
  landmark: string;
  transportType: TransportType;
  fareMinEtb: number;
  fareMaxEtb: number;
  timeWindows: TimeWindow[];
  lastTaxiTime: string | null;
  wellLitNight: boolean;
  alertType?: LiveAlertType | null;
  likesCount: number;
  dislikesCount: number;
  extraTokens: string[];
  expireAt?: Date;
}

function buildSeedPinDoc(p: SeedPinInput, now: Date): Omit<PinDoc, "_id"> {
  const tokens = Array.from(
    new Set([
      ...buildSearchTokens(p.fromPlace, p.toPlace, p.landmark),
      ...p.extraTokens.map((t) => normalizePlaceKey(t)),
    ])
  );
  const doc: Omit<PinDoc, "_id"> = {
    kind: p.kind,
    citySlug: p.citySlug,
    routeScope:
      p.routeScope ??
      (p.transportType === "intercity_bus" ? "intercity" : "intracity"),
    parentPinId: null,
    authorUsername: p.authorUsername,
    location: {
      type: "Point",
      coordinates: [p.lng, p.lat],
    },
    fromPlace: p.fromPlace,
    toPlace: p.toPlace,
    fromKey: normalizePlaceKey(p.fromPlace),
    toKey: normalizePlaceKey(p.toPlace),
    searchTokens: tokens,
    landmark: p.landmark,
    transportType: p.transportType,
    fareMinEtb: p.fareMinEtb,
    fareMaxEtb: p.fareMaxEtb,
    timeWindows: p.timeWindows,
    lastTaxiTime: p.lastTaxiTime,
    wellLitNight: p.wellLitNight,
    alertType: p.alertType ?? null,
    likesCount: p.likesCount,
    dislikesCount: p.dislikesCount,
    score: p.likesCount - p.dislikesCount,
    status: "active",
    lastConfirmedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  if (p.expireAt) {
    doc.expireAt = p.expireAt;
  }
  return doc;
}

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const db = await getDb();
    const pinsCol = db.collection<PinDoc>("pins");
    const chatCol = db.collection<ChatMessageDoc>("chat_messages");
    const now = new Date();
    const usersCol = db.collection<UserDoc>("users");

    const seedUsers: Array<Omit<UserDoc, "_id">> = [
      {
        username: "abiy_bole",
        displayName: "Abiy Tesfaye",
        city: "Addis Ababa",
        preferredLang: "en",
        deviceTokenHash: hashDeviceToken("seed-token-abiy-bole"),
        trustScore: 145,
        tier: "Trusted Guide",
        stats: { pinsCreated: 4, likesReceived: 32, dislikesReceived: 1 },
        createdAt: now,
        updatedAt: now,
      },
      {
        username: "selam_piassa",
        displayName: "Selamawit Bekele",
        city: "Addis Ababa",
        preferredLang: "am",
        deviceTokenHash: hashDeviceToken("seed-token-selam-piassa"),
        trustScore: 85,
        tier: "Regular",
        stats: { pinsCreated: 3, likesReceived: 18, dislikesReceived: 0 },
        createdAt: now,
        updatedAt: now,
      },
      {
        username: "dawit_megenagna",
        displayName: "Dawit Girma",
        city: "Addis Ababa",
        preferredLang: "en",
        deviceTokenHash: hashDeviceToken("seed-token-dawit-megenagna"),
        trustScore: 270,
        tier: "City Navigator",
        stats: { pinsCreated: 3, likesReceived: 64, dislikesReceived: 2 },
        createdAt: now,
        updatedAt: now,
      },
    ];

    for (const u of seedUsers) {
      await usersCol.updateOne(
        { username: u.username },
        { $setOnInsert: u },
        { upsert: true }
      );
    }

    const ninetyMinsLater = new Date(now.getTime() + 90 * 60 * 1000);
    const existingCount = await pinsCol.countDocuments({}, { limit: 1 });

    if (existingCount === 0) {
      const addisPins: SeedPinInput[] = [
        {
          kind: "permanent",
          citySlug: "addis-ababa",
          authorUsername: "dawit_megenagna",
          lat: 9.0206,
          lng: 38.8021,
          fromPlace: "Megenagna",
          toPlace: "Bole",
          landmark: "Zefmesh Grand Mall Taxi Bay",
          transportType: "minibus",
          fareMinEtb: 15,
          fareMaxEtb: 20,
          timeWindows: ["morning", "daytime", "evening"],
          lastTaxiTime: "21:30",
          wellLitNight: true,
          likesCount: 24,
          dislikesCount: 1,
          extraTokens: ["መገናኛ", "ቦሌ", "zefmesh"],
        },
        {
          kind: "permanent",
          citySlug: "addis-ababa",
          authorUsername: "abiy_bole",
          lat: 8.9978,
          lng: 38.7872,
          fromPlace: "Bole",
          toPlace: "Mexico",
          landmark: "Bole Medhanialem Roundabout South Stop",
          transportType: "sheger_bus",
          fareMinEtb: 10,
          fareMaxEtb: 15,
          timeWindows: ["morning", "daytime", "evening"],
          lastTaxiTime: "20:45",
          wellLitNight: true,
          likesCount: 19,
          dislikesCount: 0,
          extraTokens: ["ቦሌ", "ሜክሲኮ", "medhanialem"],
        },
        {
          kind: "permanent",
          citySlug: "addis-ababa",
          authorUsername: "selam_piassa",
          lat: 9.0333,
          lng: 38.7503,
          fromPlace: "Piassa",
          toPlace: "4 Kilo",
          landmark: "St. George Church Taxi Queue",
          transportType: "minibus",
          fareMinEtb: 10,
          fareMaxEtb: 15,
          timeWindows: ["morning", "daytime", "evening", "late_night"],
          lastTaxiTime: "22:00",
          wellLitNight: true,
          likesCount: 14,
          dislikesCount: 0,
          extraTokens: ["ፒያሳ", "አራት ኪሎ", "giorgis"],
        },
        {
          kind: "permanent",
          citySlug: "addis-ababa",
          authorUsername: "selam_piassa",
          lat: 9.0359,
          lng: 38.7638,
          fromPlace: "4 Kilo",
          toPlace: "Megenagna",
          landmark: "AAU Science Faculty Gate Bus Shelter",
          transportType: "anbessa_bus",
          fareMinEtb: 8,
          fareMaxEtb: 10,
          timeWindows: ["morning", "daytime", "evening"],
          lastTaxiTime: "20:15",
          wellLitNight: true,
          likesCount: 17,
          dislikesCount: 1,
          extraTokens: ["አራት ኪሎ", "መገናኛ", "aau"],
        },
        {
          kind: "permanent",
          citySlug: "addis-ababa",
          authorUsername: "abiy_bole",
          lat: 9.0105,
          lng: 38.7448,
          fromPlace: "Mexico",
          toPlace: "Tor Hailoch",
          landmark: "Mexico LRT Station West Exit",
          transportType: "light_rail",
          fareMinEtb: 6,
          fareMaxEtb: 10,
          timeWindows: ["morning", "daytime", "evening"],
          lastTaxiTime: "21:00",
          wellLitNight: true,
          likesCount: 21,
          dislikesCount: 0,
          extraTokens: ["ሜክሲኮ", "ጦር ኃይሎች", "lrt", "rail"],
        },
        {
          kind: "permanent",
          citySlug: "addis-ababa",
          authorUsername: "dawit_megenagna",
          lat: 9.0245,
          lng: 38.8432,
          fromPlace: "CMC",
          toPlace: "Megenagna",
          landmark: "CMC Michael Church Corner",
          transportType: "bajaj",
          fareMinEtb: 20,
          fareMaxEtb: 30,
          timeWindows: ["morning", "daytime", "evening", "late_night"],
          lastTaxiTime: "22:30",
          wellLitNight: false,
          likesCount: 11,
          dislikesCount: 0,
          extraTokens: ["ሲኤምሲ", "መገናኛ", "michael"],
        },
        {
          kind: "permanent",
          citySlug: "addis-ababa",
          authorUsername: "abiy_bole",
          lat: 9.0169,
          lng: 38.7691,
          fromPlace: "Kazanchis",
          toPlace: "Sarbet",
          landmark: "ECA / Intercontinental Road Minibus Bay",
          transportType: "minibus",
          fareMinEtb: 15,
          fareMaxEtb: 20,
          timeWindows: ["morning", "daytime", "evening"],
          lastTaxiTime: "21:00",
          wellLitNight: true,
          likesCount: 9,
          dislikesCount: 0,
          extraTokens: ["ካዛንቺስ", "ሳርቤት", "eca"],
        },
        {
          kind: "permanent",
          citySlug: "addis-ababa",
          authorUsername: "selam_piassa",
          lat: 8.9268,
          lng: 38.7715,
          fromPlace: "Kaliti",
          toPlace: "Mexico",
          landmark: "Kaliti Total Terminal",
          transportType: "anbessa_bus",
          fareMinEtb: 10,
          fareMaxEtb: 15,
          timeWindows: ["morning", "daytime", "evening"],
          lastTaxiTime: "20:30",
          wellLitNight: true,
          likesCount: 15,
          dislikesCount: 1,
          extraTokens: ["ቃሊቲ", "ሜክሲኮ", "terminal"],
        },
        {
          kind: "live_alert",
          citySlug: "addis-ababa",
          authorUsername: "dawit_megenagna",
          lat: 9.0209,
          lng: 38.8018,
          fromPlace: "Megenagna",
          toPlace: "CMC",
          landmark: "Megenagna Roundabout East Queue",
          transportType: "minibus",
          fareMinEtb: 20,
          fareMaxEtb: 25,
          timeWindows: ["evening"],
          lastTaxiTime: null,
          wellLitNight: true,
          alertType: "long_queue",
          likesCount: 6,
          dislikesCount: 0,
          extraTokens: ["መገናኛ", "ሲኤምሲ", "queue"],
          expireAt: ninetyMinsLater,
        },
        {
          kind: "live_alert",
          citySlug: "addis-ababa",
          authorUsername: "abiy_bole",
          lat: 9.0078,
          lng: 38.7168,
          fromPlace: "Tor Hailoch",
          toPlace: "Sarbet",
          landmark: "Tor Hailoch Bridge Approach",
          transportType: "minibus",
          fareMinEtb: 15,
          fareMaxEtb: 25,
          timeWindows: ["evening"],
          lastTaxiTime: null,
          wellLitNight: true,
          alertType: "fare_surge",
          likesCount: 4,
          dislikesCount: 0,
          extraTokens: ["ጦር ኃይሎች", "ሳርቤት", "surge"],
          expireAt: ninetyMinsLater,
        },
      ];
      await pinsCol.insertMany(addisPins.map((p) => buildSeedPinDoc(p, now)));
    } else {
      await pinsCol.updateMany(
        { citySlug: { $exists: false } },
        { $set: { citySlug: "addis-ababa", routeScope: "intracity" } }
      );
    }

    const regionalPins: SeedPinInput[] = [
      {
        kind: "permanent",
        citySlug: "adama",
        authorUsername: "dawit_megenagna",
        lat: 8.5414,
        lng: 39.2689,
        fromPlace: "Posta Bet",
        toPlace: "ASTU Gate",
        landmark: "Posta Bet Main Bajaj Stand",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 25,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:00",
        wellLitNight: true,
        likesCount: 12,
        dislikesCount: 0,
        extraTokens: ["አዳማ", "ፖስታ ቤት", "adama"],
      },
      {
        kind: "permanent",
        citySlug: "adama",
        routeScope: "intercity",
        authorUsername: "abiy_bole",
        lat: 8.5378,
        lng: 39.2651,
        fromPlace: "Adama Bus Station",
        toPlace: "Addis Ababa (Kaliti)",
        landmark: "Adama Expressway Coach Bay",
        transportType: "intercity_bus",
        fareMinEtb: 150,
        fareMaxEtb: 200,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "19:30",
        wellLitNight: true,
        likesCount: 18,
        dislikesCount: 0,
        extraTokens: ["አዳማ", "መናኸሪያ", "expressway"],
      },
      {
        kind: "permanent",
        citySlug: "hawassa",
        authorUsername: "selam_piassa",
        lat: 7.0622,
        lng: 38.4765,
        fromPlace: "Piassa Hawassa",
        toPlace: "Hawassa University",
        landmark: "Piassa Lakefront Bajaj Queue",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 20,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:30",
        wellLitNight: true,
        likesCount: 15,
        dislikesCount: 0,
        extraTokens: ["ሀዋሳ", "ፒያሳ", "hawassa"],
      },
      {
        kind: "permanent",
        citySlug: "hawassa",
        routeScope: "intercity",
        authorUsername: "abiy_bole",
        lat: 7.0585,
        lng: 38.4911,
        fromPlace: "Hawassa Bus Station",
        toPlace: "Addis Ababa",
        landmark: "Hawassa Main Intercity Terminal Gate 2",
        transportType: "intercity_bus",
        fareMinEtb: 450,
        fareMaxEtb: 550,
        timeWindows: ["morning", "daytime"],
        lastTaxiTime: "16:30",
        wellLitNight: true,
        likesCount: 14,
        dislikesCount: 0,
        extraTokens: ["ሀዋሳ", "መናኸሪያ", "selam bus"],
      },
      {
        kind: "permanent",
        citySlug: "bahir-dar",
        authorUsername: "dawit_megenagna",
        lat: 11.5944,
        lng: 37.3879,
        fromPlace: "Giyorgis",
        toPlace: "Peda Campus",
        landmark: "St. George Square Minibus Bay",
        transportType: "minibus",
        fareMinEtb: 15,
        fareMaxEtb: 20,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:00",
        wellLitNight: true,
        likesCount: 11,
        dislikesCount: 0,
        extraTokens: ["ባሕር ዳር", "ጊዮርጊስ", "bahir dar"],
      },
      {
        kind: "permanent",
        citySlug: "dire-dawa",
        authorUsername: "abiy_bole",
        lat: 9.5968,
        lng: 41.8645,
        fromPlace: "Kezira",
        toPlace: "Sabian",
        landmark: "Kezira Fountain Bajaj Stand",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 25,
        timeWindows: ["morning", "daytime", "evening", "late_night"],
        lastTaxiTime: "22:30",
        wellLitNight: true,
        likesCount: 13,
        dislikesCount: 0,
        extraTokens: ["ድሬዳዋ", "ከዚራ", "dire dawa"],
      },
      {
        kind: "permanent",
        citySlug: "mekelle",
        authorUsername: "selam_piassa",
        lat: 13.4962,
        lng: 39.4731,
        fromPlace: "Romanat Square",
        toPlace: "Adi Haki",
        landmark: "Romanat North Minibus Stop",
        transportType: "minibus",
        fareMinEtb: 15,
        fareMaxEtb: 20,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "20:30",
        wellLitNight: true,
        likesCount: 10,
        dislikesCount: 0,
        extraTokens: ["መቐለ", "ሮማናት", "mekelle"],
      },
      {
        kind: "permanent",
        citySlug: "gondar",
        authorUsername: "dawit_megenagna",
        lat: 12.6031,
        lng: 37.4664,
        fromPlace: "Piassa Gondar",
        toPlace: "Azezo",
        landmark: "Gondar Piassa South Taxi Bay",
        transportType: "minibus",
        fareMinEtb: 15,
        fareMaxEtb: 25,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "20:00",
        wellLitNight: true,
        likesCount: 9,
        dislikesCount: 0,
        extraTokens: ["ጎንደር", "አዘዞ", "gondar"],
      },
      {
        kind: "permanent",
        citySlug: "jimma",
        authorUsername: "abiy_bole",
        lat: 7.6761,
        lng: 36.8342,
        fromPlace: "Markato Jimma",
        toPlace: "Jimma University",
        landmark: "Markato Bajaj Line",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 20,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:00",
        wellLitNight: true,
        likesCount: 8,
        dislikesCount: 0,
        extraTokens: ["ጅማ", "መርካቶ", "jimma"],
      },
      {
        kind: "permanent",
        citySlug: "bishoftu",
        routeScope: "intercity",
        authorUsername: "selam_piassa",
        lat: 8.7501,
        lng: 38.9821,
        fromPlace: "Bishoftu Bus Station",
        toPlace: "Addis Ababa (Kaliti)",
        landmark: "Bishoftu Highway Minibus Bay",
        transportType: "intercity_bus",
        fareMinEtb: 60,
        fareMaxEtb: 85,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "20:30",
        wellLitNight: true,
        likesCount: 16,
        dislikesCount: 0,
        extraTokens: ["ቢሾፍቱ", "ቃሊቲ", "bishoftu"],
      },
      {
        kind: "permanent",
        citySlug: "dessie",
        authorUsername: "dawit_megenagna",
        lat: 11.1338,
        lng: 39.6335,
        fromPlace: "Piassa Dessie",
        toPlace: "Buanbua Wuha",
        landmark: "Piassa Dessie Bajaj Stand",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 25,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:00",
        wellLitNight: true,
        likesCount: 10,
        dislikesCount: 0,
        extraTokens: ["ደሴ", "ፒያሳ", "dessie"],
      },
      {
        kind: "permanent",
        citySlug: "dessie",
        routeScope: "intercity",
        authorUsername: "abiy_bole",
        lat: 11.1258,
        lng: 39.6312,
        fromPlace: "Dessie Bus Station",
        toPlace: "Addis Ababa (Lamberet)",
        landmark: "Dessie Main Intercity Terminal",
        transportType: "intercity_bus",
        fareMinEtb: 550,
        fareMaxEtb: 700,
        timeWindows: ["morning", "daytime"],
        lastTaxiTime: "15:00",
        wellLitNight: true,
        likesCount: 12,
        dislikesCount: 0,
        extraTokens: ["ደሴ", "መናኸሪያ", "lamberet"],
      },
      {
        kind: "permanent",
        citySlug: "shashamane",
        authorUsername: "selam_piassa",
        lat: 7.1975,
        lng: 38.5998,
        fromPlace: "Arada Shashamane",
        toPlace: "Awasho",
        landmark: "Arada Central Bajaj Queue",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 20,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:00",
        wellLitNight: true,
        likesCount: 9,
        dislikesCount: 0,
        extraTokens: ["ሻሸመኔ", "አራዳ", "shashamane"],
      },
      {
        kind: "permanent",
        citySlug: "shashamane",
        routeScope: "intercity",
        authorUsername: "abiy_bole",
        lat: 7.1948,
        lng: 38.6054,
        fromPlace: "Shashamane Bus Station",
        toPlace: "Hawassa",
        landmark: "Shashamane-Hawassa Minibus Bay",
        transportType: "minibus",
        fareMinEtb: 40,
        fareMaxEtb: 60,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "19:30",
        wellLitNight: true,
        likesCount: 11,
        dislikesCount: 0,
        extraTokens: ["ሻሸመኔ", "ሀዋሳ", "መናኸሪያ"],
      },
      {
        kind: "permanent",
        citySlug: "arba-minch",
        authorUsername: "dawit_megenagna",
        lat: 6.0335,
        lng: 37.5521,
        fromPlace: "Sikela",
        toPlace: "Arba Minch University",
        landmark: "Sikela Market Bajaj Stand",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 25,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:30",
        wellLitNight: true,
        likesCount: 10,
        dislikesCount: 0,
        extraTokens: ["አርባ ምንጭ", "ሲቀላ", "arba minch"],
      },
      {
        kind: "permanent",
        citySlug: "arba-minch",
        authorUsername: "selam_piassa",
        lat: 6.0124,
        lng: 37.5418,
        fromPlace: "Secha",
        toPlace: "Sikela",
        landmark: "Secha Hilltop Minibus Stop",
        transportType: "minibus",
        fareMinEtb: 10,
        fareMaxEtb: 15,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "20:30",
        wellLitNight: true,
        likesCount: 8,
        dislikesCount: 0,
        extraTokens: ["ሰቻ", "ሲቀላ", "arba minch"],
      },
      {
        kind: "permanent",
        citySlug: "harar",
        authorUsername: "abiy_bole",
        lat: 9.3128,
        lng: 42.1331,
        fromPlace: "Jegol Gate",
        toPlace: "Arategna",
        landmark: "Jegol Wall Main Bajaj Stand",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 20,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:30",
        wellLitNight: true,
        likesCount: 11,
        dislikesCount: 0,
        extraTokens: ["ሐረር", "ጀጎል", "harar"],
      },
      {
        kind: "permanent",
        citySlug: "harar",
        routeScope: "intercity",
        authorUsername: "dawit_megenagna",
        lat: 9.3178,
        lng: 42.1089,
        fromPlace: "Harar Bus Station",
        toPlace: "Dire Dawa",
        landmark: "Harar-Dire Dawa Minibus Terminal",
        transportType: "minibus",
        fareMinEtb: 60,
        fareMaxEtb: 80,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "19:00",
        wellLitNight: true,
        likesCount: 13,
        dislikesCount: 0,
        extraTokens: ["ሐረር", "ድሬዳዋ", "መናኸሪያ"],
      },
      {
        kind: "permanent",
        citySlug: "jigjiga",
        authorUsername: "selam_piassa",
        lat: 9.3512,
        lng: 42.7965,
        fromPlace: "Taiwan Market",
        toPlace: "Jigjiga University",
        landmark: "Taiwan Market Bajaj Line",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 25,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:00",
        wellLitNight: true,
        likesCount: 9,
        dislikesCount: 0,
        extraTokens: ["ጅግጅጋ", "ታይዋን", "jigjiga"],
      },
      {
        kind: "permanent",
        citySlug: "jigjiga",
        routeScope: "intercity",
        authorUsername: "abiy_bole",
        lat: 9.3478,
        lng: 42.7912,
        fromPlace: "Jigjiga Bus Station",
        toPlace: "Harar",
        landmark: "Jigjiga Main Coach Terminal",
        transportType: "intercity_bus",
        fareMinEtb: 120,
        fareMaxEtb: 160,
        timeWindows: ["morning", "daytime"],
        lastTaxiTime: "17:00",
        wellLitNight: true,
        likesCount: 10,
        dislikesCount: 0,
        extraTokens: ["ጅግጅጋ", "ሐረር", "መናኸሪያ"],
      },
      {
        kind: "permanent",
        citySlug: "debre-birhan",
        routeScope: "intercity",
        authorUsername: "dawit_megenagna",
        lat: 9.6815,
        lng: 39.5341,
        fromPlace: "Debre Birhan Bus Station",
        toPlace: "Addis Ababa (Lamberet)",
        landmark: "Debre Birhan Highway Coach Bay",
        transportType: "intercity_bus",
        fareMinEtb: 180,
        fareMaxEtb: 230,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "18:30",
        wellLitNight: true,
        likesCount: 14,
        dislikesCount: 0,
        extraTokens: ["ደብረ ብርሃን", "ላምበረት", "debre birhan"],
      },
      {
        kind: "permanent",
        citySlug: "debre-birhan",
        authorUsername: "selam_piassa",
        lat: 9.6712,
        lng: 39.5245,
        fromPlace: "Tebassie",
        toPlace: "Debre Birhan University",
        landmark: "Tebassie Square Bajaj Stop",
        transportType: "bajaj",
        fareMinEtb: 10,
        fareMaxEtb: 20,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:00",
        wellLitNight: true,
        likesCount: 8,
        dislikesCount: 0,
        extraTokens: ["ጠባሴ", "ደብረ ብርሃን", "university"],
      },
      {
        kind: "permanent",
        citySlug: "nekemte",
        authorUsername: "abiy_bole",
        lat: 9.0852,
        lng: 36.5481,
        fromPlace: "Bakanisa",
        toPlace: "Wollega University",
        landmark: "Bakanisa Junction Bajaj Queue",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 20,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "20:30",
        wellLitNight: true,
        likesCount: 9,
        dislikesCount: 0,
        extraTokens: ["ነቀምት", "ባካኒሳ", "nekemte"],
      },
      {
        kind: "permanent",
        citySlug: "nekemte",
        routeScope: "intercity",
        authorUsername: "dawit_megenagna",
        lat: 9.0811,
        lng: 36.5534,
        fromPlace: "Nekemte Bus Station",
        toPlace: "Addis Ababa (Autobus Tera)",
        landmark: "Nekemte Regional Bus Terminal",
        transportType: "intercity_bus",
        fareMinEtb: 450,
        fareMaxEtb: 550,
        timeWindows: ["morning", "daytime"],
        lastTaxiTime: "15:30",
        wellLitNight: true,
        likesCount: 11,
        dislikesCount: 0,
        extraTokens: ["ነቀምት", "መናኸሪያ", "wollega"],
      },
      {
        kind: "permanent",
        citySlug: "wolaita-sodo",
        authorUsername: "selam_piassa",
        lat: 6.8965,
        lng: 37.7542,
        fromPlace: "Tona",
        toPlace: "Wolaita Sodo University",
        landmark: "Tona Roundabout Bajaj Stand",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 20,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:00",
        wellLitNight: true,
        likesCount: 10,
        dislikesCount: 0,
        extraTokens: ["ወላይታ ሶዶ", "ቶና", "sodo"],
      },
      {
        kind: "permanent",
        citySlug: "wolaita-sodo",
        routeScope: "intercity",
        authorUsername: "abiy_bole",
        lat: 6.9012,
        lng: 37.7485,
        fromPlace: "Sodo Bus Station",
        toPlace: "Hawassa",
        landmark: "Sodo Main Intercity Terminal",
        transportType: "intercity_bus",
        fareMinEtb: 200,
        fareMaxEtb: 260,
        timeWindows: ["morning", "daytime"],
        lastTaxiTime: "17:00",
        wellLitNight: true,
        likesCount: 9,
        dislikesCount: 0,
        extraTokens: ["ሶዶ", "ሀዋሳ", "መናኸሪያ"],
      },
      {
        kind: "permanent",
        citySlug: "hosaena",
        authorUsername: "dawit_megenagna",
        lat: 7.5492,
        lng: 37.8518,
        fromPlace: "Hosaena Bus Station",
        toPlace: "Wachemo University",
        landmark: "Hosaena Station Bajaj Bay",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 20,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:00",
        wellLitNight: true,
        likesCount: 8,
        dislikesCount: 0,
        extraTokens: ["ሆሳዕና", "ዋቸሞ", "hosaena"],
      },
      {
        kind: "permanent",
        citySlug: "hosaena",
        authorUsername: "selam_piassa",
        lat: 7.5541,
        lng: 37.8462,
        fromPlace: "Sech Duna",
        toPlace: "Hosaena Bus Station",
        landmark: "Sech Duna Crossroad Stop",
        transportType: "minibus",
        fareMinEtb: 10,
        fareMaxEtb: 15,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "20:00",
        wellLitNight: true,
        likesCount: 7,
        dislikesCount: 0,
        extraTokens: ["ሰች ዱና", "ሆሳዕና", "hosaena"],
      },
      {
        kind: "permanent",
        citySlug: "semera",
        authorUsername: "abiy_bole",
        lat: 11.7925,
        lng: 41.0092,
        fromPlace: "Semera Center",
        toPlace: "Semera University",
        landmark: "Semera Main Road Bajaj Stand",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 25,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:30",
        wellLitNight: true,
        likesCount: 8,
        dislikesCount: 0,
        extraTokens: ["ሰመራ", "ዩኒቨርሲቲ", "semera"],
      },
      {
        kind: "permanent",
        citySlug: "semera",
        routeScope: "intercity",
        authorUsername: "dawit_megenagna",
        lat: 11.7891,
        lng: 41.0045,
        fromPlace: "Semera Bus Station",
        toPlace: "Awash",
        landmark: "Semera-Awash Corridor Terminal",
        transportType: "intercity_bus",
        fareMinEtb: 250,
        fareMaxEtb: 320,
        timeWindows: ["morning", "daytime"],
        lastTaxiTime: "16:30",
        wellLitNight: true,
        likesCount: 9,
        dislikesCount: 0,
        extraTokens: ["ሰመራ", "አዋሽ", "afar"],
      },
      {
        kind: "permanent",
        citySlug: "gambela",
        authorUsername: "selam_piassa",
        lat: 8.2512,
        lng: 34.5841,
        fromPlace: "Gambela Market",
        toPlace: "Gambela University",
        landmark: "Gambela Central Market Bajaj Queue",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 25,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:00",
        wellLitNight: true,
        likesCount: 8,
        dislikesCount: 0,
        extraTokens: ["ጋምቤላ", "ገበያ", "gambela"],
      },
      {
        kind: "permanent",
        citySlug: "gambela",
        authorUsername: "abiy_bole",
        lat: 8.2485,
        lng: 34.5892,
        fromPlace: "Baro Bridge",
        toPlace: "Gambela Market",
        landmark: "Baro Bridge North Approach Stop",
        transportType: "minibus",
        fareMinEtb: 10,
        fareMaxEtb: 15,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "20:00",
        wellLitNight: true,
        likesCount: 7,
        dislikesCount: 0,
        extraTokens: ["ባሮ", "ጋምቤላ", "bridge"],
      },
      {
        kind: "permanent",
        citySlug: "assosa",
        authorUsername: "dawit_megenagna",
        lat: 10.0672,
        lng: 34.5175,
        fromPlace: "Assosa Center",
        toPlace: "Assosa University",
        landmark: "Assosa Town Square Bajaj Stand",
        transportType: "bajaj",
        fareMinEtb: 15,
        fareMaxEtb: 20,
        timeWindows: ["morning", "daytime", "evening"],
        lastTaxiTime: "21:00",
        wellLitNight: true,
        likesCount: 8,
        dislikesCount: 0,
        extraTokens: ["አሶሳ", "ዩኒቨርሲቲ", "assosa"],
      },
      {
        kind: "permanent",
        citySlug: "assosa",
        routeScope: "intercity",
        authorUsername: "abiy_bole",
        lat: 10.0645,
        lng: 34.5212,
        fromPlace: "Assosa Bus Station",
        toPlace: "Nekemte",
        landmark: "Assosa Regional Coach Terminal",
        transportType: "intercity_bus",
        fareMinEtb: 380,
        fareMaxEtb: 460,
        timeWindows: ["morning", "daytime"],
        lastTaxiTime: "15:30",
        wellLitNight: true,
        likesCount: 9,
        dislikesCount: 0,
        extraTokens: ["አሶሳ", "ነቀምት", "መናኸሪያ"],
      },
    ];

    const seededCities = new Set(await pinsCol.distinct("citySlug"));
    const missingRegionalPins = regionalPins.filter(
      (p) => !seededCities.has(p.citySlug)
    );
    if (missingRegionalPins.length > 0) {
      await pinsCol.insertMany(
        missingRegionalPins.map((p) => buildSeedPinDoc(p, now))
      );
    }

    const chatCount = await chatCol.countDocuments({}, { limit: 1 });
    if (chatCount === 0) {
      const chatExpireAt = new Date(now.getTime() + CHAT_TTL_MS);
      const starterChats: Array<Omit<ChatMessageDoc, "_id">> = [
        {
          citySlug: "addis-ababa",
          authorUsername: "dawit_megenagna",
          authorTier: "City Navigator",
          message: "Megenagna to Bole minibuses moving fast near Zefmesh bay right now.",
          pinId: null,
          pinSummary: null,
          createdAt: now,
          expireAt: chatExpireAt,
        },
        {
          citySlug: "addis-ababa",
          authorUsername: "selam_piassa",
          authorTier: "Regular",
          message: "4 Kilo to Piassa queue is light, normal 10-15 ETB fare.",
          pinId: null,
          pinSummary: null,
          createdAt: now,
          expireAt: chatExpireAt,
        },
        {
          citySlug: "adama",
          authorUsername: "abiy_bole",
          authorTier: "Trusted Guide",
          message: "Expressway coaches from Adama Bus Station departing every 20 mins.",
          pinId: null,
          pinSummary: null,
          createdAt: now,
          expireAt: chatExpireAt,
        },
        {
          citySlug: "hawassa",
          authorUsername: "selam_piassa",
          authorTier: "Regular",
          message: "Piassa to Hawassa University bajajs available along the lake road.",
          pinId: null,
          pinSummary: null,
          createdAt: now,
          expireAt: chatExpireAt,
        },
      ];
      await chatCol.insertMany(starterChats);
    }
  })().catch((err) => {
    seedPromise = null;
    throw err;
  });

  return seedPromise;
}

export async function nearbyPins(params: {
  lat?: number;
  lng?: number;
  city?: string;
  citySlug?: string;
  radiusMeters?: number;
  from?: string;
  to?: string;
  transportType?: string;
  kind?: string;
  type?: string;
  viewerUsername?: string;
}): Promise<PinDTO[]> {
  await ensureSeeded();

  const {
    lat: rawLat,
    lng: rawLng,
    city,
    citySlug,
    radiusMeters: rawRadius,
    from,
    to,
    transportType,
    kind,
    type,
    viewerUsername,
  } = params;

  let lat = rawLat;
  let lng = rawLng;
  let defaultRadius = 6000;
  const requestedCity = citySlug?.trim() || city?.trim();

  if (lat === undefined || lng === undefined) {
    if (!requestedCity) {
      throw new HttpError(400, "lat/lng or city parameter is required");
    }
    const cityObj = getCityByNameOrSlug(requestedCity);
    if (!cityObj) {
      throw new HttpError(400, `Unknown city: ${requestedCity}`);
    }
    lat = cityObj.center.lat;
    lng = cityObj.center.lng;
    defaultRadius = cityObj.defaultRadiusMeters;
  }

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new HttpError(400, "Invalid lat parameter");
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new HttpError(400, "Invalid lng parameter");
  }
  const safeRadius = Math.min(Math.max(rawRadius || defaultRadius, 100), 50000);

  const db = await getDb();
  const now = new Date();
  const andFilters: Filter<PinDoc>[] = [activePinFilter(now)];

  if (transportType && VALID_TRANSPORT_TYPES.includes(transportType as TransportType)) {
    andFilters.push({ transportType: transportType as TransportType });
  }
  if (kind === "permanent" || kind === "live_alert") {
    andFilters.push({ kind });
  }
  if (type) {
    if (type === "live_alert") {
      andFilters.push({ kind: "live_alert" });
    } else if (type === "bus") {
      andFilters.push({
        transportType: { $in: ["anbessa_bus", "sheger_bus"] },
      });
    } else if (VALID_TRANSPORT_TYPES.includes(type as TransportType)) {
      andFilters.push({ transportType: type as TransportType });
    }
  }

  if (from?.trim()) {
    const fk = normalizePlaceKey(from);
    if (fk) {
      const rx = new RegExp(escapeRegex(fk), "i");
      andFilters.push({
        $or: [{ fromKey: rx }, { searchTokens: rx }, { fromPlace: rx }],
      });
    }
  }

  if (to?.trim()) {
    const tk = normalizePlaceKey(to);
    if (tk) {
      const rx = new RegExp(escapeRegex(tk), "i");
      andFilters.push({
        $or: [{ toKey: rx }, { searchTokens: rx }, { toPlace: rx }],
      });
    }
  }

  const docs = await db
    .collection<PinDoc>("pins")
    .aggregate<PinDoc>([
      {
        $geoNear: {
          near: { type: "Point", coordinates: [lng, lat] },
          distanceField: "distanceMeters",
          maxDistance: safeRadius,
          spherical: true,
          query: { $and: andFilters },
        },
      },
      { $sort: { distanceMeters: 1, score: -1 } },
      { $limit: 100 },
    ])
    .toArray();

  return hydratePins(docs, viewerUsername);
}

export async function getPinById(
  pinId: string,
  viewerUsername?: string
): Promise<PinDTO> {
  if (!ObjectId.isValid(pinId)) {
    throw new HttpError(400, "Invalid pin ID");
  }
  await ensureSeeded();
  const db = await getDb();
  const now = new Date();
  const doc = await db.collection<PinDoc>("pins").findOne({
    $and: [{ _id: new ObjectId(pinId) }, activePinFilter(now)],
  });
  if (!doc) {
    throw new HttpError(404, "Pin not found or expired");
  }
  const [dto] = await hydratePins([doc], viewerUsername);
  return dto;
}

export async function createPin(
  authorUser: UserDoc,
  input: CreatePinInput
): Promise<PinDTO> {
  await ensureSeeded();

  const kind: PinKind = input.kind === "live_alert" ? "live_alert" : "permanent";
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new HttpError(400, "Invalid latitude");
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new HttpError(400, "Invalid longitude");
  }

  const fromPlace = input.fromPlace?.trim();
  const toPlace = input.toPlace?.trim();
  const landmark = input.landmark?.trim();
  if (!fromPlace || !toPlace || !landmark) {
    throw new HttpError(400, "fromPlace, toPlace, and landmark are required");
  }
  if (!VALID_TRANSPORT_TYPES.includes(input.transportType)) {
    throw new HttpError(400, "Invalid transportType");
  }

  const fareMinEtb =
    input.fareMinEtb !== undefined && input.fareMinEtb !== null
      ? Number(input.fareMinEtb)
      : null;
  const fareMaxEtb =
    input.fareMaxEtb !== undefined && input.fareMaxEtb !== null
      ? Number(input.fareMaxEtb)
      : null;
  if (fareMinEtb !== null && (!Number.isFinite(fareMinEtb) || fareMinEtb < 0)) {
    throw new HttpError(400, "Invalid fareMinEtb");
  }
  if (fareMaxEtb !== null && (!Number.isFinite(fareMaxEtb) || fareMaxEtb < 0)) {
    throw new HttpError(400, "Invalid fareMaxEtb");
  }
  if (fareMinEtb !== null && fareMaxEtb !== null && fareMinEtb > fareMaxEtb) {
    throw new HttpError(400, "fareMinEtb cannot be greater than fareMaxEtb");
  }

  const timeWindows = Array.isArray(input.timeWindows)
    ? input.timeWindows.filter((tw) => VALID_TIME_WINDOWS.includes(tw))
    : [];

  const alertType =
    kind === "live_alert" &&
    input.alertType &&
    VALID_ALERT_TYPES.includes(input.alertType)
      ? input.alertType
      : kind === "live_alert"
        ? "long_queue"
        : null;

  const clientRequestId = input.clientRequestId?.trim() || undefined;
  const db = await getDb();
  const pinsCol = db.collection<PinDoc>("pins");

  if (clientRequestId) {
    const existing = await pinsCol.findOne({
      authorUsername: authorUser.username,
      clientRequestId,
    });
    if (existing) {
      const [dto] = await hydratePins([existing], authorUser.username);
      return dto;
    }
  }

  const now = new Date();
  const fromKey = normalizePlaceKey(fromPlace);
  const toKey = normalizePlaceKey(toPlace);
  const resolvedCity = input.citySlug?.trim()
    ? getCityByNameOrSlug(input.citySlug.trim())?.slug ?? findNearestCity(lat, lng).slug
    : findNearestCity(lat, lng).slug;
  const routeScope: "intracity" | "intercity" =
    input.routeScope === "intercity" || input.transportType === "intercity_bus"
      ? "intercity"
      : "intracity";

  const doc: Omit<PinDoc, "_id"> = {
    kind,
    citySlug: resolvedCity,
    routeScope,
    parentPinId: input.parentPinId ?? null,
    authorUsername: authorUser.username,
    location: {
      type: "Point",
      coordinates: [lng, lat],
    },
    fromPlace,
    toPlace,
    fromKey,
    toKey,
    searchTokens: buildSearchTokens(fromPlace, toPlace, landmark),
    landmark,
    transportType: input.transportType,
    fareMinEtb,
    fareMaxEtb,
    timeWindows:
      timeWindows.length > 0 ? timeWindows : ["morning", "daytime", "evening"],
    lastTaxiTime: input.lastTaxiTime?.trim() || null,
    wellLitNight: Boolean(input.wellLitNight),
    alertType,
    likesCount: 0,
    dislikesCount: 0,
    score: 0,
    status: "active",
    lastConfirmedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  if (clientRequestId) {
    doc.clientRequestId = clientRequestId;
  }
  if (kind === "live_alert") {
    doc.expireAt = new Date(now.getTime() + 90 * 60 * 1000);
  }

  let insertedId: ObjectId;
  try {
    const res = await pinsCol.insertOne(doc);
    insertedId = res.insertedId;
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000 && clientRequestId) {
      const existing = await pinsCol.findOne({
        authorUsername: authorUser.username,
        clientRequestId,
      });
      if (existing) {
        const [dto] = await hydratePins([existing], authorUser.username);
        return dto;
      }
    }
    throw err;
  }

  await db.collection<UserDoc>("users").updateOne(
    { username: authorUser.username },
    { $inc: { "stats.pinsCreated": 1 }, $set: { updatedAt: now } }
  );

  // Fan out notifications to followers of authorUsername and route fromKey->toKey
  const routeKey = `${fromKey}->${toKey}`;
  const followers = await db
    .collection<FollowDoc>("follows")
    .find({
      $or: [
        { targetType: "user", targetValue: authorUser.username },
        { targetType: "route", targetValue: routeKey },
      ],
    })
    .toArray();

  if (followers.length > 0) {
    const byRecipient = new Map<string, "followed_user_pin" | "followed_route_pin">();
    for (const f of followers) {
      if (f.followerUsername === authorUser.username) continue;
      const existingType = byRecipient.get(f.followerUsername);
      if (!existingType || f.targetType === "route") {
        byRecipient.set(
          f.followerUsername,
          f.targetType === "route" ? "followed_route_pin" : "followed_user_pin"
        );
      }
    }

    const notifExpireAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const notifDocs: Array<Omit<NotificationDoc, "_id">> = Array.from(
      byRecipient.entries()
    ).map(([recipientUsername, type]) => ({
      recipientUsername,
      type,
      title:
        type === "followed_route_pin"
          ? `New pin on ${fromPlace} -> ${toPlace}`
          : `@${authorUser.username} pinned a spot`,
      body: `${landmark} (${input.transportType.replace("_", " ")})`,
      pinId: String(insertedId),
      fromUsername: authorUser.username,
      read: false,
      createdAt: now,
      expireAt: notifExpireAt,
    }));

    if (notifDocs.length > 0) {
      await db.collection<NotificationDoc>("notifications").insertMany(notifDocs);
    }
  }

  const created = await pinsCol.findOne({ _id: insertedId });
  if (!created) {
    throw new HttpError(500, "Failed to read created pin");
  }
  const [dto] = await hydratePins([created], authorUser.username);
  return dto;
}

function reactionContrib(type: ReactionType | null | undefined): {
  likes: number;
  dislikes: number;
  score: number;
  trust: number;
} {
  if (type === "like" || type === "still_here") {
    return { likes: 1, dislikes: 0, score: 1, trust: 2 };
  }
  if (type === "dislike") {
    return { likes: 0, dislikes: 1, score: -1, trust: -3 };
  }
  return { likes: 0, dislikes: 0, score: 0, trust: 0 };
}

export async function reactToPin(
  pinId: string,
  user: UserDoc,
  type: ReactionType,
  clientRequestId?: string
): Promise<PinDTO> {
  if (!ObjectId.isValid(pinId)) {
    throw new HttpError(400, "Invalid pin ID");
  }
  if (!VALID_REACTION_TYPES.includes(type)) {
    throw new HttpError(400, "Invalid reaction type");
  }

  const db = await getDb();
  const pinsCol = db.collection<PinDoc>("pins");
  const reactionsCol = db.collection<ReactionDoc>("reactions");
  const now = new Date();
  const pinObjId = new ObjectId(pinId);

  const pin = await pinsCol.findOne({
    $and: [{ _id: pinObjId }, activePinFilter(now)],
  });
  if (!pin) {
    throw new HttpError(404, "Pin not found or expired");
  }

  if (pin.authorUsername === user.username) {
    throw new HttpError(403, "Cannot react to your own pin");
  }

  let prior: ReactionDoc | null = null;
  try {
    prior = await reactionsCol.findOneAndUpdate(
      { pinId: pinObjId, username: user.username },
      {
        $set: {
          type,
          clientRequestId: clientRequestId ?? null,
          updatedAt: now,
        },
        $setOnInsert: {
          pinId: pinObjId,
          username: user.username,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: "before" }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      prior = await reactionsCol.findOneAndUpdate(
        { pinId: pinObjId, username: user.username },
        {
          $set: {
            type,
            clientRequestId: clientRequestId ?? null,
            updatedAt: now,
          },
        },
        { returnDocument: "before" }
      );
    } else {
      throw err;
    }
  }

  const prevContrib = reactionContrib(prior?.type ?? null);
  const nextContrib = reactionContrib(type);

  const likesDelta = nextContrib.likes - prevContrib.likes;
  const dislikesDelta = nextContrib.dislikes - prevContrib.dislikes;
  const scoreDelta = nextContrib.score - prevContrib.score;
  const trustDelta = nextContrib.trust - prevContrib.trust;

  const isConfirm = type === "like" || type === "still_here";
  const isStaleConfirm =
    type === "still_here" &&
    prior?.type !== "still_here" &&
    now.getTime() - pin.lastConfirmedAt.getTime() > STALE_PIN_MS;
  const pinUpdateSet: Record<string, unknown> = { updatedAt: now };
  if (isConfirm) {
    pinUpdateSet.lastConfirmedAt = now;
  }

  let updatedPin: PinDoc | null = pin;
  if (likesDelta !== 0 || dislikesDelta !== 0 || scoreDelta !== 0 || isConfirm) {
    updatedPin = await pinsCol.findOneAndUpdate(
      { _id: pinObjId },
      {
        ...(likesDelta !== 0 || dislikesDelta !== 0 || scoreDelta !== 0
          ? {
              $inc: {
                likesCount: likesDelta,
                dislikesCount: dislikesDelta,
                score: scoreDelta,
              },
            }
          : {}),
        $set: pinUpdateSet,
      },
      { returnDocument: "after" }
    );

    if (updatedPin) {
      const shouldHide =
        updatedPin.score <= -5 ||
        (updatedPin.dislikesCount >= 5 &&
          updatedPin.dislikesCount > updatedPin.likesCount * 2);
      const nextStatus = shouldHide ? "hidden" : "active";
      if (updatedPin.status !== nextStatus) {
        await pinsCol.updateOne(
          { _id: pinObjId },
          { $set: { status: nextStatus } }
        );
        updatedPin.status = nextStatus;
      }
    }
  }

  if (trustDelta !== 0 || likesDelta !== 0 || dislikesDelta !== 0) {
    await db.collection<UserDoc>("users").updateOne(
      { username: pin.authorUsername },
      [
        {
          $set: {
            "stats.likesReceived": {
              $max: [0, { $add: ["$stats.likesReceived", likesDelta] }],
            },
            "stats.dislikesReceived": {
              $max: [0, { $add: ["$stats.dislikesReceived", dislikesDelta] }],
            },
            trustScore: {
              $max: [0, { $add: ["$trustScore", trustDelta] }],
            },
            updatedAt: now,
          },
        },
        {
          $set: {
            tier: {
              $switch: {
                branches: [
                  {
                    case: { $gte: ["$trustScore", 250] },
                    then: "City Navigator",
                  },
                  {
                    case: { $gte: ["$trustScore", 100] },
                    then: "Trusted Guide",
                  },
                  { case: { $gte: ["$trustScore", 60] }, then: "Regular" },
                ],
                default: "New Commuter",
              },
            },
          },
        },
      ]
    );
  }

  if (isStaleConfirm) {
    await db.collection<UserDoc>("users").updateOne(
      { username: user.username },
      [
        {
          $set: {
            trustScore: { $add: ["$trustScore", 3] },
            updatedAt: now,
          },
        },
        {
          $set: {
            tier: {
              $switch: {
                branches: [
                  {
                    case: { $gte: ["$trustScore", 250] },
                    then: "City Navigator",
                  },
                  {
                    case: { $gte: ["$trustScore", 100] },
                    then: "Trusted Guide",
                  },
                  { case: { $gte: ["$trustScore", 60] }, then: "Regular" },
                ],
                default: "New Commuter",
              },
            },
          },
        },
      ]
    );
  }

  const finalPin = updatedPin ?? pin;
  const [dto] = await hydratePins([finalPin], user.username);
  return dto;
}

export async function suggestRoutes(
  from: string,
  to: string,
  viewerUsername?: string,
  citySlug?: string
): Promise<RouteSuggestionResult> {
  await ensureSeeded();

  const fromTrim = from.trim();
  const toTrim = to.trim();
  const fromKey = normalizePlaceKey(fromTrim);
  const toKey = normalizePlaceKey(toTrim);

  if (!fromKey || !toKey) {
    throw new HttpError(400, "Both from and to parameters are required");
  }

  const db = await getDb();
  const pinsCol = db.collection<PinDoc>("pins");
  const baseFilter = activePinFilter();

  const fromRx = new RegExp(escapeRegex(fromKey), "i");
  const toRx = new RegExp(escapeRegex(toKey), "i");

  const activeCity =
    (citySlug ? getCityByNameOrSlug(citySlug) : undefined) ??
    getCityBySlug("addis-ababa")!;
  const cityHubs = activeCity.hubs
    .map((h) => h.name)
    .filter((hub) => {
      const hubKey = normalizePlaceKey(hub);
      return hubKey !== fromKey && hubKey !== toKey;
    });

  const hubRegexes = cityHubs.map((hub) => ({
    hubName: hub,
    rx: new RegExp(escapeRegex(normalizePlaceKey(hub)), "i"),
  }));

  const [directDocs, firstLegAll, secondLegAll] = await Promise.all([
    pinsCol
      .find({
        $and: [
          baseFilter,
          { $or: [{ fromKey: fromRx }, { searchTokens: fromRx }] },
          { $or: [{ toKey: toRx }, { searchTokens: toRx }] },
        ],
      })
      .sort({ score: -1, likesCount: -1 })
      .limit(10)
      .toArray(),
    hubRegexes.length > 0
      ? pinsCol
          .find({
            $and: [
              baseFilter,
              { citySlug: activeCity.slug },
              { $or: [{ fromKey: fromRx }, { searchTokens: fromRx }] },
              {
                $or: hubRegexes.flatMap((h) => [
                  { toKey: h.rx },
                  { searchTokens: h.rx },
                ]),
              },
            ],
          })
          .sort({ score: -1 })
          .limit(30)
          .toArray()
      : Promise.resolve([] as PinDoc[]),
    hubRegexes.length > 0
      ? pinsCol
          .find({
            $and: [
              baseFilter,
              { citySlug: activeCity.slug },
              {
                $or: hubRegexes.flatMap((h) => [
                  { fromKey: h.rx },
                  { searchTokens: h.rx },
                ]),
              },
              { $or: [{ toKey: toRx }, { searchTokens: toRx }] },
            ],
          })
          .sort({ score: -1 })
          .limit(30)
          .toArray()
      : Promise.resolve([] as PinDoc[]),
  ]);

  const transferHubs: RouteSuggestionResult["transferHubs"] = [];
  const docToDtoMap = new Map<string, PinDTO>();
  const allLegDocs = [...firstLegAll, ...secondLegAll];
  if (allLegDocs.length > 0) {
    const hydratedLegs = await hydratePins(allLegDocs, viewerUsername);
    for (const dto of hydratedLegs) {
      docToDtoMap.set(dto.id, dto);
    }
  }

  for (const { hubName, rx } of hubRegexes) {
    const firstLegPins = firstLegAll
      .filter((d) => rx.test(d.toKey) || d.searchTokens.some((t) => rx.test(t)))
      .slice(0, 4)
      .map((d) => docToDtoMap.get(String(d._id)))
      .filter((d): d is PinDTO => Boolean(d));

    const secondLegPins = secondLegAll
      .filter((d) => rx.test(d.fromKey) || d.searchTokens.some((t) => rx.test(t)))
      .slice(0, 4)
      .map((d) => docToDtoMap.get(String(d._id)))
      .filter((d): d is PinDTO => Boolean(d));

    if (firstLegPins.length > 0 && secondLegPins.length > 0) {
      transferHubs.push({
        hubName,
        firstLegPins,
        secondLegPins,
      });
    }
  }

  const directPins = await hydratePins(directDocs, viewerUsername);
  return {
    from: fromTrim,
    to: toTrim,
    directPins,
    transferHubs,
  };
}

function normalizeFollowTarget(
  targetType: string,
  targetValue: string
): { targetType: "user" | "route"; targetValue: string } {
  if (targetType !== "user" && targetType !== "route") {
    throw new HttpError(400, "targetType must be 'user' or 'route'");
  }
  const clean = targetValue?.trim();
  if (!clean) {
    throw new HttpError(400, "targetValue is required");
  }

  if (targetType === "user") {
    return { targetType: "user", targetValue: clean.toLowerCase() };
  }

  const parts = clean.split("->");
  if (parts.length !== 2) {
    throw new HttpError(400, "Route targetValue must be 'from->to'");
  }
  const f = normalizePlaceKey(parts[0]);
  const t = normalizePlaceKey(parts[1]);
  if (!f || !t) {
    throw new HttpError(400, "Route targetValue must be 'from->to'");
  }
  return { targetType: "route", targetValue: `${f}->${t}` };
}

export async function getFollows(followerUsername: string) {
  const db = await getDb();
  const docs = await db
    .collection<FollowDoc>("follows")
    .find({ followerUsername })
    .sort({ createdAt: -1 })
    .toArray();
  return docs.map((d) => ({
    id: String(d._id),
    targetType: d.targetType,
    targetValue: d.targetValue,
    createdAt: d.createdAt.toISOString(),
  }));
}

export async function followTarget(
  followerUsername: string,
  rawTargetType: string,
  rawTargetValue: string
) {
  const { targetType, targetValue } = normalizeFollowTarget(
    rawTargetType,
    rawTargetValue
  );
  if (targetType === "user" && targetValue === followerUsername) {
    throw new HttpError(400, "Cannot follow yourself");
  }

  const db = await getDb();
  const now = new Date();
  await db.collection<FollowDoc>("follows").updateOne(
    { followerUsername, targetType, targetValue },
    {
      $setOnInsert: {
        followerUsername,
        targetType,
        targetValue,
        createdAt: now,
      },
    },
    { upsert: true }
  );

  return { followerUsername, targetType, targetValue, following: true };
}

export async function unfollowTarget(
  followerUsername: string,
  rawTargetType: string,
  rawTargetValue: string
) {
  const { targetType, targetValue } = normalizeFollowTarget(
    rawTargetType,
    rawTargetValue
  );
  const db = await getDb();
  await db
    .collection<FollowDoc>("follows")
    .deleteOne({ followerUsername, targetType, targetValue });

  return { followerUsername, targetType, targetValue, following: false };
}

export async function getNotifications(
  username: string
): Promise<{ notifications: NotificationDTO[]; unreadCount: number }> {
  const db = await getDb();
  const col = db.collection<NotificationDoc>("notifications");
  const now = new Date();

  const docs = await col
    .find({ recipientUsername: username, expireAt: { $gt: now } })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();

  const unreadCount = await col.countDocuments({
    recipientUsername: username,
    read: false,
    expireAt: { $gt: now },
  });

  return {
    notifications: docs.map((d) => ({
      id: String(d._id),
      recipientUsername: d.recipientUsername,
      type: d.type,
      title: d.title,
      body: d.body,
      pinId: d.pinId,
      fromUsername: d.fromUsername,
      read: d.read,
      createdAt: d.createdAt.toISOString(),
    })),
    unreadCount,
  };
}

export async function markNotificationsRead(
  username: string,
  ids?: string[]
): Promise<{ modifiedCount: number }> {
  const db = await getDb();
  const col = db.collection<NotificationDoc>("notifications");

  const filter: Filter<NotificationDoc> = {
    recipientUsername: username,
    read: false,
  };

  if (Array.isArray(ids) && ids.length > 0) {
    const validIds = ids
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));
    if (validIds.length > 0) {
      filter._id = { $in: validIds };
    }
  }

  const res = await col.updateMany(filter, { $set: { read: true } });
  return { modifiedCount: res.modifiedCount };
}

export async function getUserProfile(
  username: string,
  viewerUsername?: string
): Promise<{ user: PublicUser; pins: PinDTO[] }> {
  await ensureSeeded();

  const normalized = username.trim().toLowerCase();
  const db = await getDb();
  const userDoc = await db
    .collection<UserDoc>("users")
    .findOne({ username: normalized });
  if (!userDoc) {
    throw new HttpError(404, "User not found");
  }

  const followersCount = await db.collection<FollowDoc>("follows").countDocuments({
    targetType: "user",
    targetValue: normalized,
  });

  const pinDocs = await db
    .collection<PinDoc>("pins")
    .find({
      $and: [activePinFilter(), { authorUsername: normalized }],
    })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();

  const pins = await hydratePins(pinDocs, viewerUsername);
  return {
    user: toPublicUser(userDoc, followersCount),
    pins,
  };
}

export async function listChatMessages(
  citySlug: string,
  limit = 40
): Promise<ChatMessageDTO[]> {
  await ensureSeeded();

  const city = getCityByNameOrSlug(citySlug || "addis-ababa");
  if (!city) {
    throw new HttpError(400, `Unknown city: ${citySlug}`);
  }

  const safeLimit = Math.min(Math.max(limit || 40, 1), 100);
  const db = await getDb();
  const now = new Date();
  const docs = await db
    .collection<ChatMessageDoc>("chat_messages")
    .find({ citySlug: city.slug, expireAt: { $gt: now } })
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .toArray();

  return docs.reverse().map((d) => ({
    id: String(d._id),
    citySlug: d.citySlug,
    authorUsername: d.authorUsername,
    authorTier: d.authorTier,
    message: d.message,
    pinId: d.pinId ?? null,
    pinSummary: d.pinSummary ?? null,
    createdAt: d.createdAt.toISOString(),
    expireAt: d.expireAt.toISOString(),
  }));
}

export async function postChatMessage(
  user: UserDoc,
  citySlug: string,
  rawMessage: string,
  pinId?: string | null
): Promise<ChatMessageDTO> {
  await ensureSeeded();

  const city = getCityByNameOrSlug(citySlug || "addis-ababa");
  if (!city) {
    throw new HttpError(400, `Unknown city: ${citySlug}`);
  }

  const message = rawMessage?.trim();
  if (!message || message.length > 280) {
    throw new HttpError(400, "Message must be between 1 and 280 characters");
  }

  const db = await getDb();
  const chatCol = db.collection<ChatMessageDoc>("chat_messages");
  const now = new Date();

  const recent = await chatCol.findOne({
    authorUsername: user.username,
    createdAt: { $gt: new Date(now.getTime() - CHAT_COOLDOWN_MS) },
  });
  if (recent) {
    throw new HttpError(429, "Please wait 3 seconds before sending another message");
  }

  let resolvedPinId: string | null = null;
  let pinSummary: string | null = null;
  if (pinId && ObjectId.isValid(pinId)) {
    const pin = await db.collection<PinDoc>("pins").findOne({
      $and: [{ _id: new ObjectId(pinId) }, activePinFilter(now)],
    });
    if (pin) {
      resolvedPinId = String(pin._id);
      pinSummary = `${pin.fromPlace} -> ${pin.toPlace} (${pin.landmark})`;
    }
  }

  const expireAt = new Date(now.getTime() + CHAT_TTL_MS);
  const doc: Omit<ChatMessageDoc, "_id"> = {
    citySlug: city.slug,
    authorUsername: user.username,
    authorTier: computeUserTier(user.trustScore),
    message,
    pinId: resolvedPinId,
    pinSummary,
    createdAt: now,
    expireAt,
  };

  const res = await chatCol.insertOne(doc);
  return {
    id: String(res.insertedId),
    citySlug: doc.citySlug,
    authorUsername: doc.authorUsername,
    authorTier: doc.authorTier,
    message: doc.message,
    pinId: doc.pinId,
    pinSummary: doc.pinSummary,
    createdAt: doc.createdAt.toISOString(),
    expireAt: doc.expireAt.toISOString(),
  };
}

export async function estimateCorridorFare(
  citySlug: string,
  from: string,
  to: string,
  transportType?: string
): Promise<FareEstimateDTO> {
  await ensureSeeded();

  const city = getCityByNameOrSlug(citySlug || "addis-ababa");
  if (!city) {
    throw new HttpError(400, `Unknown city: ${citySlug}`);
  }

  const fromTrim = from.trim();
  const toTrim = to.trim();
  const fromKey = normalizePlaceKey(fromTrim);
  const toKey = normalizePlaceKey(toTrim);
  if (!fromKey || !toKey) {
    throw new HttpError(400, "Both from and to parameters are required");
  }

  const db = await getDb();
  const now = new Date();
  const fromRx = new RegExp(escapeRegex(fromKey), "i");
  const toRx = new RegExp(escapeRegex(toKey), "i");

  const filters: Filter<PinDoc>[] = [
    activePinFilter(now),
    { citySlug: city.slug },
    { $or: [{ fromKey: fromRx }, { searchTokens: fromRx }, { fromPlace: fromRx }] },
    { $or: [{ toKey: toRx }, { searchTokens: toRx }, { toPlace: toRx }] },
  ];

  const validType =
    transportType && VALID_TRANSPORT_TYPES.includes(transportType as TransportType)
      ? (transportType as TransportType)
      : undefined;
  if (validType) {
    filters.push({ transportType: validType });
  }

  const docs = await db
    .collection<PinDoc>("pins")
    .find({ $and: filters })
    .limit(50)
    .toArray();

  const collectFareStats = (items: PinDoc[]) => {
    const mins: number[] = [];
    const maxs: number[] = [];
    const mids: number[] = [];
    for (const d of items) {
      const min = typeof d.fareMinEtb === "number" ? d.fareMinEtb : null;
      const max = typeof d.fareMaxEtb === "number" ? d.fareMaxEtb : null;
      if (min !== null) mins.push(min);
      if (max !== null) maxs.push(max);
      if (min !== null && max !== null) {
        mids.push((min + max) / 2);
      } else if (min !== null) {
        mids.push(min);
      } else if (max !== null) {
        mids.push(max);
      }
    }
    return { mins, maxs, mids };
  };

  const permanentDocs = docs.filter((d) => d.kind === "permanent");
  const permStats = collectFareStats(permanentDocs);
  const hasPermFareData =
    permStats.mins.length > 0 ||
    permStats.maxs.length > 0 ||
    permStats.mids.length > 0;
  const { mins, maxs, mids } = hasPermFareData
    ? permStats
    : collectFareStats(docs);

  const typicalMinEtb = mins.length > 0 ? Math.min(...mins) : null;
  const typicalMaxEtb = maxs.length > 0 ? Math.max(...maxs) : null;
  const avgFareEtb =
    mids.length > 0
      ? Math.round((mids.reduce((a, b) => a + b, 0) / mids.length) * 10) / 10
      : null;

  const hasSurgeAlert = docs.some(
    (d) =>
      d.kind === "live_alert" &&
      (d.alertType === "fare_surge" ||
        (avgFareEtb !== null &&
          avgFareEtb > 0 &&
          typeof d.fareMaxEtb === "number" &&
          d.fareMaxEtb > avgFareEtb * 1.5))
  );

  const surgeDetected =
    hasSurgeAlert ||
    (avgFareEtb !== null &&
      typicalMaxEtb !== null &&
      avgFareEtb > 0 &&
      typicalMaxEtb > avgFareEtb * 1.5);

  return {
    citySlug: city.slug,
    fromPlace: fromTrim,
    toPlace: toTrim,
    transportType: validType ?? "all",
    sampleCount: docs.length,
    typicalMinEtb,
    typicalMaxEtb,
    avgFareEtb,
    surgeDetected,
  };
}

export async function savePushSubscription(
  username: string,
  subscription: {
    endpoint: string;
    keys: {
      p256dh: string;
      auth: string;
    };
  }
): Promise<void> {
  const endpoint = subscription?.endpoint?.trim();
  const p256dh = subscription?.keys?.p256dh?.trim();
  const auth = subscription?.keys?.auth?.trim();
  if (!endpoint || !p256dh || !auth) {
    throw new HttpError(400, "Invalid push subscription payload");
  }

  const db = await getDb();
  const now = new Date();
  await db.collection<PushSubscriptionDoc>("push_subscriptions").updateOne(
    { endpoint },
    {
      $set: {
        username,
        endpoint,
        keys: { p256dh, auth },
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true }
  );
}

export async function deletePushSubscription(
  username: string,
  endpoint: string
): Promise<{ deletedCount: number }> {
  const cleanEndpoint = endpoint?.trim();
  if (!cleanEndpoint) {
    throw new HttpError(400, "endpoint is required");
  }
  const db = await getDb();
  const res = await db
    .collection<PushSubscriptionDoc>("push_subscriptions")
    .deleteOne({ username, endpoint: cleanEndpoint });
  return { deletedCount: res.deletedCount };
}
