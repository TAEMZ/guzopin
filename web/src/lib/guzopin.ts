import { Filter, ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import {
  UserDoc,
  hashDeviceToken,
  resolveUserTrialAndPlan,
  toPublicUser,
} from "./auth";
import { HttpError } from "./errors";
import { ETHIOPIAN_HUBS } from "./geocode";
import {
  findNearestCity,
  getCityByNameOrSlug,
  getCityBySlug,
  haversineKm,
} from "./cities";
import {
  ChatMessageDTO,
  ChatReplySnippet,
  ChatSharedLocation,
  ChatSharedPin,
  FareEstimateDTO,
  FareVerdict,
  LiveAlertType,
  MultiLegRouteDTO,
  NotificationDTO,
  PinDTO,
  PinKind,
  PublicUser,
  QueueStatus,
  ReactionType,
  RouteSuggestionResult,
  SavedCommuteDTO,
  TimeWindow,
  TransferRouteDTO,
  TransportType,
  UserTier,
  WeatherTag,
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
  "ride",
  "feres",
  "yango",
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

const VALID_QUEUE_STATUSES: QueueStatus[] = [
  "no_line",
  "moving",
  "long_queue",
  "no_taxis",
];

const VALID_FARE_VERDICTS: FareVerdict[] = ["fair", "overpriced"];

const VALID_WEATHER_TAGS: WeatherTag[] = ["normal", "night", "rain"];

const MAX_PHOTO_DATA_URL_LENGTH = 260000;
const PHOTO_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_LANDMARK_TAGS = 4;
const MAX_LANDMARK_TAG_LEN = 32;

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
  routeDistanceMeters?: number;
  queueStatus?: QueueStatus | null;
  queueUpdatedAt?: Date | null;
  weatherTag?: WeatherTag | null;
  fairCount?: number;
  overpricedCount?: number;
  photoDataUrl?: string | null;
  landmarkTags?: string[];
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
  fareVerdict?: FareVerdict | null;
  clientRequestId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface SavedCommuteDoc {
  _id?: ObjectId;
  username: string;
  label: string;
  fromPlace: string;
  toPlace: string;
  city: string;
  createdAt: Date;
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
  type: "followed_user_pin" | "followed_route_pin" | "pin_confirmed" | "update_request";
  title: string;
  body: string;
  pinId: string;
  fromUsername: string;
  note?: string | null;
  requestStatus?: "pending" | "approved" | "dismissed" | null;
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
  imageDataUrl?: string | null;
  mentions?: string[];
  replyTo?: ChatReplySnippet | null;
  sharedLocation?: ChatSharedLocation | null;
  sharedPin?: ChatSharedPin | null;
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
  queueStatus?: QueueStatus;
  weatherTag?: WeatherTag;
  photoDataUrl?: string;
  landmarkTags?: string[];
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

function computePinRouteDistanceMeters(doc: PinDoc): number | undefined {
  if (
    typeof doc.routeDistanceMeters === "number" &&
    Number.isFinite(doc.routeDistanceMeters) &&
    doc.routeDistanceMeters > 0
  ) {
    return Math.round(doc.routeDistanceMeters);
  }
  const coords = doc.location?.coordinates;
  if (!coords || coords.length < 2) return undefined;
  const [fromLng, fromLat] = coords;
  const toLow = (doc.toPlace ?? "").trim().toLowerCase();
  if (!toLow) return undefined;

  const city =
    getCityBySlug(doc.citySlug ?? "addis-ababa") ?? getCityBySlug("addis-ababa");
  const hubs = city?.hubs ?? [];
  let match = hubs.find(
    (h) =>
      h.name.toLowerCase() === toLow ||
      h.nameAm.toLowerCase() === toLow ||
      h.name.toLowerCase().includes(toLow) ||
      toLow.includes(h.name.toLowerCase())
  );
  if (!match) {
    const fallbackHub = ETHIOPIAN_HUBS.find(
      (h) =>
        h.name.toLowerCase() === toLow ||
        h.name.toLowerCase().includes(toLow) ||
        toLow.includes(h.name.toLowerCase())
    );
    if (fallbackHub) {
      match = {
        name: fallbackHub.name,
        nameAm: fallbackHub.name,
        lat: fallbackHub.lat,
        lng: fallbackHub.lng,
      };
    }
  }
  if (!match) return undefined;
  const km = haversineKm(fromLat, fromLng, match.lat, match.lng);
  if (!Number.isFinite(km) || km < 0.05) return undefined;
  return Math.round(km * 1000 * 1.25);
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
  const routeDistanceMeters = computePinRouteDistanceMeters(doc);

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
    ...(typeof routeDistanceMeters === "number"
      ? { routeDistanceMeters }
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
    ...(doc.queueStatus ? { queueStatus: doc.queueStatus } : {}),
    ...(doc.queueUpdatedAt
      ? { queueUpdatedAt: doc.queueUpdatedAt.toISOString() }
      : {}),
    ...(doc.weatherTag ? { weatherTag: doc.weatherTag } : {}),
    fairCount: doc.fairCount ?? 0,
    overpricedCount: doc.overpricedCount ?? 0,
    ...(doc.photoDataUrl ? { photoDataUrl: doc.photoDataUrl } : {}),
    ...(doc.landmarkTags && doc.landmarkTags.length > 0
      ? { landmarkTags: doc.landmarkTags }
      : {}),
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
  const pinIds = viewerUsername
    ? docs.map((d) => d._id).filter((id): id is ObjectId => Boolean(id))
    : [];

  const [userDocs, reactions] = await Promise.all([
    db
      .collection<UserDoc>("users")
      .find({ username: { $in: usernames } })
      .project<
        Pick<
          UserDoc,
          "username" | "trustScore" | "tier" | "plan" | "proExpiresAt" | "createdAt" | "trialEndsAt"
        >
      >({
        username: 1,
        trustScore: 1,
        tier: 1,
        plan: 1,
        proExpiresAt: 1,
        createdAt: 1,
        trialEndsAt: 1,
      })
      .toArray(),
    viewerUsername && pinIds.length > 0
      ? db
          .collection<ReactionDoc>("reactions")
          .find({
            pinId: { $in: pinIds },
            username: viewerUsername,
          })
          .toArray()
      : Promise.resolve([] as ReactionDoc[]),
  ]);

  const authorMap = new Map<string, { trustScore: number; tier: UserTier }>();
  for (const u of userDocs) {
    const isProActive = resolveUserTrialAndPlan(u).plan === "pro";
    authorMap.set(u.username, {
      trustScore: u.trustScore,
      tier: computeUserTier(u.trustScore, isProActive),
    });
  }

  const reactionMap = new Map<string, ReactionType>();
  for (const r of reactions) {
    reactionMap.set(String(r.pinId), r.type);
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
  routeDistanceMeters?: number;
  queueStatus?: QueueStatus | null;
  queueUpdatedAt?: Date | null;
  weatherTag?: WeatherTag | null;
  fairCount?: number;
  overpricedCount?: number;
  photoDataUrl?: string | null;
  landmarkTags?: string[];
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

const NEARBY_CACHE_TTL_MS = 5 * 60_000;
const NEARBY_CACHE_MAX = 120;
const nearbyCache = new Map<string, { pins: PinDTO[]; expiresAt: number }>();

export function invalidateNearbyPinsCache(): void {
  nearbyCache.clear();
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
  const hasPlaceFilter = Boolean(from?.trim() || to?.trim());
  const safeRadius = hasPlaceFilter
    ? Math.max(rawRadius || 0, 45000)
    : Math.min(Math.max(rawRadius || defaultRadius, 100), 50000);

  const cacheKey = [
    lat.toFixed(3),
    lng.toFixed(3),
    safeRadius,
    from?.trim().toLowerCase() ?? "",
    to?.trim().toLowerCase() ?? "",
    transportType ?? "",
    kind ?? "",
    type ?? "",
    viewerUsername ?? "",
  ].join("|");
  const cached = nearbyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    nearbyCache.delete(cacheKey);
    nearbyCache.set(cacheKey, cached);
    return cached.pins;
  }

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
      { $limit: 500 },
    ])
    .toArray();

  const result = await hydratePins(docs, viewerUsername);
  if (nearbyCache.size >= NEARBY_CACHE_MAX) {
    const oldest = nearbyCache.keys().next().value;
    if (oldest !== undefined) nearbyCache.delete(oldest);
  }
  nearbyCache.set(cacheKey, { pins: result, expiresAt: Date.now() + NEARBY_CACHE_TTL_MS });
  return result;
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

  let queueStatus: QueueStatus | undefined;
  if (input.queueStatus !== undefined && input.queueStatus !== null) {
    if (!VALID_QUEUE_STATUSES.includes(input.queueStatus)) {
      throw new HttpError(400, "Invalid queueStatus");
    }
    queueStatus = input.queueStatus;
  }

  let weatherTag: WeatherTag | undefined;
  if (input.weatherTag !== undefined && input.weatherTag !== null) {
    if (!VALID_WEATHER_TAGS.includes(input.weatherTag)) {
      throw new HttpError(400, "Invalid weatherTag");
    }
    weatherTag = input.weatherTag;
  }

  let photoDataUrl: string | undefined;
  if (input.photoDataUrl !== undefined && input.photoDataUrl !== null) {
    const trimmedPhoto =
      typeof input.photoDataUrl === "string" ? input.photoDataUrl.trim() : "";
    if (trimmedPhoto.length > 0) {
      if (trimmedPhoto.length > MAX_PHOTO_DATA_URL_LENGTH) {
        throw new HttpError(
          400,
          `photoDataUrl exceeds maximum length of ${MAX_PHOTO_DATA_URL_LENGTH} characters`
        );
      }
      if (!PHOTO_DATA_URL_RE.test(trimmedPhoto)) {
        throw new HttpError(
          400,
          "photoDataUrl must be a base64-encoded jpeg, jpg, png, or webp data URL"
        );
      }
      photoDataUrl = trimmedPhoto;
    }
  }

  let landmarkTags: string[] | undefined;
  if (input.landmarkTags !== undefined && input.landmarkTags !== null) {
    if (!Array.isArray(input.landmarkTags)) {
      throw new HttpError(400, "landmarkTags must be an array");
    }
    const cleanedTags: string[] = [];
    for (const rawTag of input.landmarkTags) {
      if (typeof rawTag !== "string") {
        throw new HttpError(400, "Each landmark tag must be a string");
      }
      const trimmedTag = rawTag.trim();
      if (!trimmedTag) continue;
      if (trimmedTag.length > MAX_LANDMARK_TAG_LEN) {
        throw new HttpError(
          400,
          `Each landmark tag must be at most ${MAX_LANDMARK_TAG_LEN} characters`
        );
      }
      if (!cleanedTags.includes(trimmedTag)) {
        cleanedTags.push(trimmedTag);
      }
    }
    if (cleanedTags.length > MAX_LANDMARK_TAGS) {
      throw new HttpError(
        400,
        `Maximum ${MAX_LANDMARK_TAGS} landmarkTags allowed`
      );
    }
    if (cleanedTags.length > 0) {
      landmarkTags = cleanedTags;
    }
  }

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

  if (kind === "permanent") {
    const candidates = await pinsCol
      .find(
        {
          $and: [
            activePinFilter(now),
            {
              kind: "permanent",
              citySlug: resolvedCity,
              fromKey,
              toKey,
            },
          ],
        },
        { projection: { transportType: 1, location: 1 } }
      )
      .toArray();

    const isDuplicate = candidates.some((existing) => {
      if (existing.transportType === input.transportType) {
        return true;
      }
      const coords = existing.location?.coordinates;
      if (Array.isArray(coords) && coords.length === 2) {
        const distMeters = haversineKm(lat, lng, coords[1], coords[0]) * 1000;
        return distMeters <= 200;
      }
      return false;
    });

    if (isDuplicate) {
      throw new HttpError(
        409,
        "This terminal route already exists (same From and To). Use Request Update on the existing spot or post a 90m Live Alert."
      );
    }
  }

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
    ...(queueStatus ? { queueStatus, queueUpdatedAt: now } : {}),
    ...(weatherTag ? { weatherTag } : {}),
    fairCount: 0,
    overpricedCount: 0,
    ...(photoDataUrl ? { photoDataUrl } : {}),
    ...(landmarkTags ? { landmarkTags } : {}),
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

  await applyTrustAndPointsUpdate(
    authorUser.username,
    { pinsCreatedDelta: 1, trustDelta: 3, pointsDelta: 2 },
    now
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
  invalidateNearbyPinsCache();
  return dto;
}

export function computeTrustScore(
  stats: { pinsCreated: number; likesReceived: number; dislikesReceived: number },
  isProActive: boolean,
  baseScore = 50
): number {
  const raw =
    baseScore +
    (stats.pinsCreated ?? 0) * 3 +
    (stats.likesReceived ?? 0) * 2 -
    (stats.dislikesReceived ?? 0) * 3 +
    (isProActive ? 25 : 0);
  return Math.max(0, raw);
}

const TIER_SWITCH_EXPR = {
  $switch: {
    branches: [
      { case: { $gte: ["$trustScore", 250] }, then: "City Navigator" },
      { case: { $gte: ["$trustScore", 100] }, then: "Trusted Guide" },
      { case: { $gte: ["$trustScore", 60] }, then: "Regular" },
    ],
    default: "New Commuter",
  },
};

export async function applyTrustAndPointsUpdate(
  username: string,
  delta: {
    trustDelta?: number;
    pinsCreatedDelta?: number;
    likesDelta?: number;
    dislikesDelta?: number;
    pointsDelta?: number;
  },
  now = new Date()
): Promise<void> {
  const trustDelta = delta.trustDelta ?? 0;
  const pinsDelta = delta.pinsCreatedDelta ?? 0;
  const likesDelta = delta.likesDelta ?? 0;
  const dislikesDelta = delta.dislikesDelta ?? 0;
  const pointsDelta = delta.pointsDelta ?? 0;

  if (
    trustDelta === 0 &&
    pinsDelta === 0 &&
    likesDelta === 0 &&
    dislikesDelta === 0 &&
    pointsDelta === 0
  ) {
    return;
  }

  const db = await getDb();
  await db.collection<UserDoc>("users").updateOne(
    { username },
    [
      {
        $set: {
          "stats.pinsCreated": {
            $max: [0, { $add: [{ $ifNull: ["$stats.pinsCreated", 0] }, pinsDelta] }],
          },
          "stats.likesReceived": {
            $max: [0, { $add: [{ $ifNull: ["$stats.likesReceived", 0] }, likesDelta] }],
          },
          "stats.dislikesReceived": {
            $max: [0, { $add: [{ $ifNull: ["$stats.dislikesReceived", 0] }, dislikesDelta] }],
          },
          points: {
            $max: [0, { $add: [{ $ifNull: ["$points", 0] }, pointsDelta] }],
          },
          trustScore: {
            $max: [0, { $add: [{ $ifNull: ["$trustScore", 50] }, trustDelta] }],
          },
          updatedAt: now,
        },
      },
      {
        $set: {
          tier: TIER_SWITCH_EXPR,
        },
      },
    ]
  );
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

export interface ReactToPinOptions {
  clientRequestId?: string;
  queueStatus?: QueueStatus;
  fareVerdict?: FareVerdict;
}

export async function reactToPin(
  pinId: string,
  user: UserDoc,
  type: ReactionType,
  clientRequestIdOrOptions?: string | ReactToPinOptions
): Promise<PinDTO> {
  if (!ObjectId.isValid(pinId)) {
    throw new HttpError(400, "Invalid pin ID");
  }
  if (!VALID_REACTION_TYPES.includes(type)) {
    throw new HttpError(400, "Invalid reaction type");
  }

  const opts: ReactToPinOptions =
    typeof clientRequestIdOrOptions === "string"
      ? { clientRequestId: clientRequestIdOrOptions }
      : clientRequestIdOrOptions ?? {};
  const clientRequestId = opts.clientRequestId;

  let validQueueStatus: QueueStatus | undefined;
  if (opts.queueStatus !== undefined && opts.queueStatus !== null) {
    if (!VALID_QUEUE_STATUSES.includes(opts.queueStatus)) {
      throw new HttpError(400, "Invalid queueStatus");
    }
    validQueueStatus = opts.queueStatus;
  }

  let validFareVerdict: FareVerdict | undefined;
  if (opts.fareVerdict !== undefined && opts.fareVerdict !== null) {
    if (!VALID_FARE_VERDICTS.includes(opts.fareVerdict)) {
      throw new HttpError(400, "Invalid fareVerdict");
    }
    validFareVerdict = opts.fareVerdict;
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

  const reactionSet: Record<string, unknown> = {
    type,
    clientRequestId: clientRequestId ?? null,
    updatedAt: now,
  };
  if (validFareVerdict) {
    reactionSet.fareVerdict = validFareVerdict;
  }

  let prior: ReactionDoc | null = null;
  try {
    prior = await reactionsCol.findOneAndUpdate(
      { pinId: pinObjId, username: user.username },
      {
        $set: reactionSet,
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
          $set: reactionSet,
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

  const fairDelta = validFareVerdict
    ? (validFareVerdict === "fair" ? 1 : 0) -
      (prior?.fareVerdict === "fair" ? 1 : 0)
    : 0;
  const overpricedDelta = validFareVerdict
    ? (validFareVerdict === "overpriced" ? 1 : 0) -
      (prior?.fareVerdict === "overpriced" ? 1 : 0)
    : 0;

  const isConfirm = type === "like" || type === "still_here";
  const isStaleConfirm =
    type === "still_here" &&
    prior?.type !== "still_here" &&
    now.getTime() - pin.lastConfirmedAt.getTime() > STALE_PIN_MS;
  const pinUpdateSet: Record<string, unknown> = { updatedAt: now };
  if (isConfirm) {
    pinUpdateSet.lastConfirmedAt = now;
  }
  if (validQueueStatus) {
    pinUpdateSet.queueStatus = validQueueStatus;
    pinUpdateSet.queueUpdatedAt = now;
  }

  const incPayload: Record<string, number> = {};
  if (likesDelta !== 0) incPayload.likesCount = likesDelta;
  if (dislikesDelta !== 0) incPayload.dislikesCount = dislikesDelta;
  if (scoreDelta !== 0) incPayload.score = scoreDelta;
  if (fairDelta !== 0) incPayload.fairCount = fairDelta;
  if (overpricedDelta !== 0) incPayload.overpricedCount = overpricedDelta;

  let updatedPin: PinDoc | null = pin;
  if (
    Object.keys(incPayload).length > 0 ||
    isConfirm ||
    Boolean(validQueueStatus)
  ) {
    updatedPin = await pinsCol.findOneAndUpdate(
      { _id: pinObjId },
      {
        ...(Object.keys(incPayload).length > 0 ? { $inc: incPayload } : {}),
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

  const crossedTenLikesMilestone =
    likesDelta > 0 &&
    pin.likesCount < 10 &&
    (updatedPin?.likesCount ?? pin.likesCount) >= 10;
  const authorPointsDelta =
    (likesDelta > 0 ? likesDelta : 0) + (crossedTenLikesMilestone ? 10 : 0);

  if (
    trustDelta !== 0 ||
    likesDelta !== 0 ||
    dislikesDelta !== 0 ||
    authorPointsDelta !== 0
  ) {
    await applyTrustAndPointsUpdate(
      pin.authorUsername,
      {
        trustDelta,
        likesDelta,
        dislikesDelta,
        pointsDelta: authorPointsDelta,
      },
      now
    );
  }

  if (isStaleConfirm) {
    await applyTrustAndPointsUpdate(
      user.username,
      { trustDelta: 3, pointsDelta: 5 },
      now
    );
  }

  const finalPin = updatedPin ?? pin;
  const [dto] = await hydratePins([finalPin], user.username);
  invalidateNearbyPinsCache();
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

  const [directDocs, firstLegAll, secondLegAll, leg1Raw, leg2Raw] = await Promise.all([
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
    pinsCol
      .find({
        $and: [
          baseFilter,
          ...(citySlug ? [{ citySlug: activeCity.slug }] : []),
          { $or: [{ fromKey: fromRx }, { fromPlace: fromRx }] },
        ],
      })
      .sort({ score: -1, likesCount: -1 })
      .limit(50)
      .toArray(),
    pinsCol
      .find({
        $and: [
          baseFilter,
          ...(citySlug ? [{ citySlug: activeCity.slug }] : []),
          { $or: [{ toKey: toRx }, { toPlace: toRx }] },
        ],
      })
      .sort({ score: -1, likesCount: -1 })
      .limit(50)
      .toArray(),
  ]);

  const transferHubs: RouteSuggestionResult["transferHubs"] = [];
  const docToDtoMap = new Map<string, PinDTO>();
  const uniqueLegDocsMap = new Map<string, PinDoc>();
  for (const d of [...firstLegAll, ...secondLegAll, ...leg1Raw, ...leg2Raw]) {
    uniqueLegDocsMap.set(String(d._id), d);
  }
  const allLegDocs = Array.from(uniqueLegDocsMap.values());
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

  interface CandidatePair {
    hubKey: string;
    transferHub: string;
    leg1: PinDTO;
    leg2: PinDTO;
    exactBonus: number;
    pairScore: number;
    pairLikes: number;
  }

  const candidatePairs: CandidatePair[] = [];
  for (const d1 of leg1Raw) {
    const d1From = normalizePlaceKey(d1.fromPlace);
    const d1To = normalizePlaceKey(d1.toPlace);
    if (!d1To || d1To === fromKey || d1To === toKey) continue;
    const leg1Dto = docToDtoMap.get(String(d1._id));
    if (!leg1Dto) continue;

    for (const d2 of leg2Raw) {
      if (String(d1._id) === String(d2._id)) continue;
      const d2From = normalizePlaceKey(d2.fromPlace);
      if (d1To !== d2From) continue;
      const d2To = normalizePlaceKey(d2.toPlace);
      const leg2Dto = docToDtoMap.get(String(d2._id));
      if (!leg2Dto) continue;

      candidatePairs.push({
        hubKey: d1To,
        transferHub: d1.toPlace,
        leg1: leg1Dto,
        leg2: leg2Dto,
        exactBonus: (d1From === fromKey ? 2 : 0) + (d2To === toKey ? 2 : 0),
        pairScore: d1.score + d2.score,
        pairLikes: d1.likesCount + d2.likesCount,
      });
    }
  }

  candidatePairs.sort((a, b) => {
    if (b.exactBonus !== a.exactBonus) return b.exactBonus - a.exactBonus;
    if (b.pairScore !== a.pairScore) return b.pairScore - a.pairScore;
    return b.pairLikes - a.pairLikes;
  });

  const transferRoutes: TransferRouteDTO[] = [];
  const seenHubKeys = new Set<string>();
  for (const pair of candidatePairs) {
    if (seenHubKeys.has(pair.hubKey)) continue;
    seenHubKeys.add(pair.hubKey);

    const combinedFareMinEtb =
      pair.leg1.fareMinEtb !== null && pair.leg2.fareMinEtb !== null
        ? pair.leg1.fareMinEtb + pair.leg2.fareMinEtb
        : null;
    const combinedFareMaxEtb =
      pair.leg1.fareMaxEtb !== null && pair.leg2.fareMaxEtb !== null
        ? pair.leg1.fareMaxEtb + pair.leg2.fareMaxEtb
        : null;

    transferRoutes.push({
      transferHub: pair.transferHub,
      leg1: pair.leg1,
      leg2: pair.leg2,
      combinedFareMinEtb,
      combinedFareMaxEtb,
    });
    if (transferRoutes.length >= 3) break;
  }

  const directPins = await hydratePins(directDocs, viewerUsername);

  // Only show transfer/multi-leg suggestions when no direct route exists
  if (directPins.length > 0) {
    return {
      from: fromTrim,
      to: toTrim,
      directPins,
      transferHubs: [],
      transferRoutes: [],
      multiLegRoutes: [],
    };
  }

  // Generalized >2 leg BFS route graph (supports 2, 3, and up to 4 legs)
  const cityPinsForGraph = await pinsCol
    .find({
      $and: [
        baseFilter,
        {
          $or: [
            { citySlug: activeCity.slug },
            { routeScope: "intercity" },
          ],
        },
      ],
    })
    .sort({ score: -1, likesCount: -1 })
    .limit(240)
    .toArray();

  interface GraphEdge {
    doc: PinDoc;
    fromKey: string;
    toKey: string;
    isReverse: boolean;
  }

  const graphEdges = new Map<string, GraphEdge[]>();
  const startEdges: GraphEdge[] = [];
  for (const doc of cityPinsForGraph) {
    const fKey = normalizePlaceKey(doc.fromPlace);
    const tKey = normalizePlaceKey(doc.toPlace);
    if (!fKey || !tKey || fKey === tKey) continue;

    const forwardEdge: GraphEdge = { doc, fromKey: fKey, toKey: tKey, isReverse: false };
    const fList = graphEdges.get(fKey) ?? [];
    fList.push(forwardEdge);
    graphEdges.set(fKey, fList);

    // Also allow traversing known terminal pins in reverse (e.g. Megenagna -> Bole gives Bole -> Megenagna)
    const reverseEdge: GraphEdge = { doc, fromKey: tKey, toKey: fKey, isReverse: true };
    const rList = graphEdges.get(tKey) ?? [];
    rList.push(reverseEdge);
    graphEdges.set(tKey, rList);

    if (fKey === fromKey || fKey.includes(fromKey) || fromKey.includes(fKey)) {
      startEdges.push(forwardEdge);
    } else if (tKey === fromKey || tKey.includes(fromKey) || fromKey.includes(tKey)) {
      startEdges.push(reverseEdge);
    }
  }

  // Prefer exact start match, then directed edges, then higher pin score
  startEdges.sort((a, b) => {
    const exactA = a.fromKey === fromKey ? 0 : 1;
    const exactB = b.fromKey === fromKey ? 0 : 1;
    if (exactA !== exactB) return exactA - exactB;
    if (a.isReverse !== b.isReverse) {
      return Number(a.isReverse) - Number(b.isReverse);
    }
    return b.doc.score - a.doc.score;
  });

  interface GraphPath {
    steps: GraphEdge[];
    visitedKeys: Set<string>;
    reverseCount: number;
    scoreSum: number;
    exactBonus: number;
  }

  const foundMultiPaths: GraphPath[] = [];
  const queue: GraphPath[] = startEdges.slice(0, 48).map((edge) => ({
    steps: [edge],
    visitedKeys: new Set([edge.fromKey, edge.toKey]),
    reverseCount: edge.isReverse ? 1 : 0,
    scoreSum: edge.doc.score,
    exactBonus: edge.fromKey === fromKey ? 2 : 0,
  }));

  let expansions = 0;
  while (queue.length > 0 && expansions < 900 && foundMultiPaths.length < 24) {
    expansions++;
    const current = queue.shift()!;
    const lastStep = current.steps[current.steps.length - 1];
    const lastToKey = lastStep.toKey;

    if (
      current.steps.length >= 2 &&
      (lastToKey === toKey ||
        lastToKey.includes(toKey) ||
        toKey.includes(lastToKey))
    ) {
      foundMultiPaths.push({
        ...current,
        exactBonus: current.exactBonus + (lastToKey === toKey ? 2 : 0),
      });
      continue;
    }

    if (current.steps.length >= 4) continue;

    // Match outgoing edges from lastToKey (exact + substring hub match)
    const exactCandidates = graphEdges.get(lastToKey) ?? [];
    const subCandidates: GraphEdge[] = [];
    for (const [edgeFromKey, edges] of graphEdges.entries()) {
      if (
        edgeFromKey !== lastToKey &&
        (edgeFromKey.includes(lastToKey) || lastToKey.includes(edgeFromKey))
      ) {
        subCandidates.push(...edges.slice(0, 6));
      }
    }
    const nextCandidates: GraphEdge[] = [...exactCandidates, ...subCandidates];

    const unvisitedCandidates = nextCandidates.filter(
      (nextEdge) => !current.visitedKeys.has(nextEdge.toKey)
    );

    // Prefer exact hub match and directed edges before reverse edges at each hop
    unvisitedCandidates.sort((a, b) => {
      const exactA = a.fromKey === lastToKey ? 0 : 1;
      const exactB = b.fromKey === lastToKey ? 0 : 1;
      if (exactA !== exactB) return exactA - exactB;
      if (a.isReverse !== b.isReverse) {
        return Number(a.isReverse) - Number(b.isReverse);
      }
      return b.doc.score - a.doc.score;
    });

    for (const nextEdge of unvisitedCandidates.slice(0, 24)) {
      const nextVisited = new Set(current.visitedKeys);
      nextVisited.add(nextEdge.toKey);
      queue.push({
        steps: [...current.steps, nextEdge],
        visitedKeys: nextVisited,
        reverseCount: current.reverseCount + (nextEdge.isReverse ? 1 : 0),
        scoreSum: current.scoreSum + nextEdge.doc.score,
        exactBonus: current.exactBonus,
      });
    }
  }

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const haversineMeters = (
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number
  ): number => {
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const placeCoordsMap = new Map<string, { lat: number; lng: number }>();
  for (const h of activeCity.hubs) {
    const k = normalizePlaceKey(h.name);
    if (k) placeCoordsMap.set(k, { lat: h.lat, lng: h.lng });
  }
  for (const d of cityPinsForGraph) {
    const k = normalizePlaceKey(d.fromPlace);
    if (k && !placeCoordsMap.has(k)) {
      const [lng, lat] = d.location.coordinates;
      placeCoordsMap.set(k, { lat, lng });
    }
  }

  const resolvePlaceCoords = (
    key: string,
    fallbackDoc?: PinDoc
  ): { lat: number; lng: number } | null => {
    const exact = placeCoordsMap.get(key);
    if (exact) return exact;
    for (const [k, coords] of placeCoordsMap.entries()) {
      if (k.includes(key) || key.includes(k)) return coords;
    }
    if (fallbackDoc) {
      const [lng, lat] = fallbackDoc.location.coordinates;
      return { lat, lng };
    }
    return null;
  };

  const fromCoords = resolvePlaceCoords(fromKey);
  const destCoords = resolvePlaceCoords(toKey);

  const directHubDistMeters =
    fromCoords && destCoords
      ? haversineMeters(
          fromCoords.lat,
          fromCoords.lng,
          destCoords.lat,
          destCoords.lng
        )
      : null;

  const pathDistanceMeters = (steps: GraphEdge[]): number => {
    if (steps.length === 0) return 0;
    const points: { lat: number; lng: number }[] = [];
    const startPt = resolvePlaceCoords(steps[0].fromKey, steps[0].doc);
    if (startPt) points.push(startPt);
    for (const s of steps) {
      const pt = resolvePlaceCoords(s.toKey, s.doc);
      if (pt) points.push(pt);
    }
    let total = 0;
    for (let i = 0; i < points.length - 1; i++) {
      total += haversineMeters(
        points[i].lat,
        points[i].lng,
        points[i + 1].lat,
        points[i + 1].lng
      );
    }
    return total;
  };

  foundMultiPaths.sort((a, b) => {
    if (a.steps.length !== b.steps.length) return a.steps.length - b.steps.length;
    if (a.reverseCount !== b.reverseCount) return a.reverseCount - b.reverseCount;
    const distBucketA = Math.round(pathDistanceMeters(a.steps) / 200);
    const distBucketB = Math.round(pathDistanceMeters(b.steps) / 200);
    if (distBucketA !== distBucketB) return distBucketA - distBucketB;
    if (b.exactBonus !== a.exactBonus) return b.exactBonus - a.exactBonus;
    return b.scoreSum - a.scoreSum;
  });

  // Hydrate unique docs once
  const uniqueGraphDocs: PinDoc[] = [];
  const seenDocIds = new Set<string>();
  for (const p of foundMultiPaths) {
    for (const s of p.steps) {
      const id = s.doc._id?.toString() ?? "";
      if (id && !seenDocIds.has(id)) {
        seenDocIds.add(id);
        uniqueGraphDocs.push(s.doc);
      }
    }
  }
  const hydratedGraphList = await hydratePins(uniqueGraphDocs, viewerUsername);
  const hydratedById = new Map(hydratedGraphList.map((p) => [p.id, p]));

  const validPaths = foundMultiPaths.filter((p) => {
    if (
      directHubDistMeters !== null &&
      directHubDistMeters > 1200 &&
      pathDistanceMeters(p.steps) > directHubDistMeters * 1.8
    ) {
      return false;
    }
    return true;
  });

  const minValidHops =
    validPaths.length > 0
      ? Math.min(...validPaths.map((p) => p.steps.length))
      : 4;
  const maxAllowedHops = minValidHops <= 2 ? 3 : minValidHops;

  const hubBoardingHints = new Map<string, { landmark: string; lat: number; lng: number }[]>();
  for (const d of cityPinsForGraph) {
    const fKey = normalizePlaceKey(d.fromPlace);
    if (fKey && d.landmark) {
      const [lng, lat] = d.location.coordinates;
      const list = hubBoardingHints.get(fKey) ?? [];
      list.push({ landmark: d.landmark, lat, lng });
      hubBoardingHints.set(fKey, list);
    }
  }

  const findNearbyBoardingHint = (
    targetPlace: string,
    fallbackKey: string
  ): string | null => {
    const targetKey = normalizePlaceKey(targetPlace);
    const exactList = hubBoardingHints.get(targetKey);
    if (exactList && exactList.length > 0) {
      return exactList[0].landmark;
    }
    const targetCoords = placeCoordsMap.get(targetKey);
    const fallbackList = hubBoardingHints.get(fallbackKey);
    if (targetCoords && fallbackList) {
      for (const item of fallbackList) {
        if (
          haversineMeters(
            targetCoords.lat,
            targetCoords.lng,
            item.lat,
            item.lng
          ) <= 600
        ) {
          return item.landmark;
        }
      }
    }
    return null;
  };

  const multiLegRoutes: MultiLegRouteDTO[] = [];
  const seenSignatures = new Set<string>();
  for (const p of validPaths) {
    if (p.steps.length > maxAllowedHops) continue;

    const legs = p.steps
      .map((s, idx) => {
        const dto = hydratedById.get(s.doc._id?.toString() ?? "");
        if (!dto) return null;
        if (!s.isReverse) return dto;
        const prevStep = idx > 0 ? p.steps[idx - 1] : null;
        const prevToPlace = prevStep
          ? (prevStep.isReverse ? prevStep.doc.fromPlace : prevStep.doc.toPlace)
          : dto.toPlace;
        const boardKey = normalizePlaceKey(dto.toPlace);
        const hint = findNearbyBoardingHint(prevToPlace, boardKey);
        return {
          ...dto,
          fromPlace: dto.toPlace,
          toPlace: dto.fromPlace,
          landmark: hint
            ? `Near ${hint} (toward ${dto.fromPlace})`
            : `Board near ${prevToPlace} toward ${dto.fromPlace} (exact bay not pinned yet)`,
          isReverse: true,
        };
      })
      .filter((x): x is PinDTO => Boolean(x));
    if (legs.length < 2) continue;

    // Deduplicate by place-name path so duplicate corridor pins don't repeat the same card 4x
    const sig = legs
      .map(
        (l) =>
          `${normalizePlaceKey(l.fromPlace)}->${normalizePlaceKey(l.toPlace)}`
      )
      .join("|");
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);

    const hubs = legs.slice(0, -1).map((l) => l.toPlace);
    const hasAllMin = legs.every((l) => l.fareMinEtb !== null);
    const hasAllMax = legs.every((l) => l.fareMaxEtb !== null);

    const totalMeters = pathDistanceMeters(p.steps);
    const totalDistanceKm =
      totalMeters > 0 ? Math.round((totalMeters / 1000) * 10) / 10 : null;

    multiLegRoutes.push({
      legs,
      hubs,
      totalHops: legs.length,
      totalDistanceKm,
      combinedFareMinEtb: hasAllMin
        ? legs.reduce((sum, l) => sum + (l.fareMinEtb ?? 0), 0)
        : null,
      combinedFareMaxEtb: hasAllMax
        ? legs.reduce((sum, l) => sum + (l.fareMaxEtb ?? 0), 0)
        : null,
    });
    if (multiLegRoutes.length >= 5) break;
  }

  return {
    from: fromTrim,
    to: toTrim,
    directPins,
    transferHubs,
    transferRoutes,
    multiLegRoutes,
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
      ...(d.note ? { note: d.note } : {}),
      ...(d.requestStatus ? { requestStatus: d.requestStatus } : {}),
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

export async function updatePinByAuthor(
  pinId: string,
  authorUsername: string,
  input: {
    fromPlace?: string;
    toPlace?: string;
    landmark?: string;
    transportType?: PinDoc["transportType"];
    fareMinEtb?: number | null;
    fareMaxEtb?: number | null;
    lastTaxiTime?: string | null;
    wellLitNight?: boolean;
    queueStatus?: PinDoc["queueStatus"];
  }
): Promise<PinDTO> {
  if (!ObjectId.isValid(pinId)) {
    throw new HttpError(400, "Invalid pin ID");
  }
  const db = await getDb();
  const pinsCol = db.collection<PinDoc>("pins");
  const existing = await pinsCol.findOne({ _id: new ObjectId(pinId) });
  if (!existing) {
    throw new HttpError(404, "Pin not found");
  }
  if (existing.authorUsername !== authorUsername.toLowerCase()) {
    throw new HttpError(403, "Only the pin author can edit this pin");
  }

  const nextFrom = (input.fromPlace ?? existing.fromPlace).trim().slice(0, 80);
  const nextTo = (input.toPlace ?? existing.toPlace).trim().slice(0, 80);
  const nextLandmark = (input.landmark ?? existing.landmark).trim().slice(0, 120);
  if (!nextFrom || !nextTo) {
    throw new HttpError(400, "From and To places are required");
  }

  const fareMin =
    input.fareMinEtb === undefined
      ? existing.fareMinEtb
      : input.fareMinEtb === null
        ? null
        : Math.max(0, Math.min(50000, Math.round(input.fareMinEtb)));
  const fareMax =
    input.fareMaxEtb === undefined
      ? existing.fareMaxEtb
      : input.fareMaxEtb === null
        ? null
        : Math.max(0, Math.min(50000, Math.round(input.fareMaxEtb)));

  const now = new Date();
  await pinsCol.updateOne(
    { _id: existing._id },
    {
      $set: {
        fromPlace: nextFrom,
        toPlace: nextTo,
        fromKey: normalizePlaceKey(nextFrom),
        toKey: normalizePlaceKey(nextTo),
        landmark: nextLandmark,
        searchTokens: buildSearchTokens(nextFrom, nextTo, nextLandmark),
        transportType: input.transportType ?? existing.transportType,
        fareMinEtb: fareMin,
        fareMaxEtb:
          fareMin !== null && fareMax !== null && fareMax < fareMin
            ? fareMin
            : fareMax,
        lastTaxiTime:
          input.lastTaxiTime === undefined
            ? existing.lastTaxiTime
            : input.lastTaxiTime?.trim() || null,
        wellLitNight: input.wellLitNight ?? existing.wellLitNight,
        ...(input.queueStatus
          ? { queueStatus: input.queueStatus, queueUpdatedAt: now }
          : {}),
        updatedAt: now,
      },
    }
  );

  const updated = await pinsCol.findOne({ _id: existing._id });
  if (!updated) {
    throw new HttpError(404, "Pin not found after update");
  }
  const [dto] = await hydratePins([updated], authorUsername);
  invalidateNearbyPinsCache();
  return dto;
}

export async function deletePinByAuthor(
  pinId: string,
  authorUsername: string
): Promise<{ deleted: true; id: string }> {
  if (!ObjectId.isValid(pinId)) {
    throw new HttpError(400, "Invalid pin ID");
  }
  const db = await getDb();
  const pinsCol = db.collection<PinDoc>("pins");
  const existing = await pinsCol.findOne({ _id: new ObjectId(pinId) });
  if (!existing) {
    throw new HttpError(404, "Pin not found");
  }
  if (existing.authorUsername !== authorUsername.toLowerCase()) {
    throw new HttpError(403, "Only the pin author can delete this pin");
  }

  await pinsCol.deleteOne({ _id: existing._id });
  await db.collection<NotificationDoc>("notifications").deleteMany({ pinId });
  invalidateNearbyPinsCache();
  return { deleted: true, id: pinId };
}

export async function requestPinUpdate(
  pinId: string,
  requesterUsername: string,
  note: string
): Promise<{ ok: true }> {
  if (!ObjectId.isValid(pinId)) {
    throw new HttpError(400, "Invalid pin ID");
  }
  const cleanNote = note.trim().slice(0, 280);
  if (cleanNote.length < 3) {
    throw new HttpError(400, "Please enter a short note (at least 3 characters)");
  }

  const db = await getDb();
  const pin = await db
    .collection<PinDoc>("pins")
    .findOne({ _id: new ObjectId(pinId) });
  if (!pin) {
    throw new HttpError(404, "Pin not found");
  }

  const requester = requesterUsername.trim().toLowerCase();
  if (pin.authorUsername === requester) {
    throw new HttpError(400, "You can edit your own pin directly");
  }

  const now = new Date();
  await db.collection<NotificationDoc>("notifications").insertOne({
    recipientUsername: pin.authorUsername,
    type: "update_request",
    title: `Update request from @${requester}`,
    body: `${pin.fromPlace} → ${pin.toPlace}: "${cleanNote}"`,
    pinId,
    fromUsername: requester,
    note: cleanNote,
    requestStatus: "pending",
    read: false,
    createdAt: now,
    expireAt: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
  });

  return { ok: true };
}

export async function resolveUpdateRequestNotification(
  notificationId: string,
  authorUsername: string,
  action: "approve" | "dismiss"
): Promise<{ ok: true; notification: NotificationDTO }> {
  if (!ObjectId.isValid(notificationId)) {
    throw new HttpError(400, "Invalid notification ID");
  }

  const db = await getDb();
  const notifCol = db.collection<NotificationDoc>("notifications");
  const notif = await notifCol.findOne({
    _id: new ObjectId(notificationId),
    recipientUsername: authorUsername.toLowerCase(),
  });
  if (!notif) {
    throw new HttpError(404, "Notification not found");
  }

  const nextStatus = action === "approve" ? "approved" : "dismissed";
  await notifCol.updateOne(
    { _id: notif._id },
    { $set: { requestStatus: nextStatus, read: true } }
  );

  if (action === "approve" && notif.fromUsername) {
    const usersCol = db.collection<UserDoc>("users");
    const requesterDoc = await usersCol.findOne({
      username: notif.fromUsername,
    });
    if (requesterDoc) {
      const nextTrust = requesterDoc.trustScore + 3;
      await usersCol.updateOne(
        { _id: requesterDoc._id },
        {
          $set: {
            trustScore: nextTrust,
            tier: computeUserTier(nextTrust),
          },
          $inc: { points: 2 },
        }
      );
    }

    const now = new Date();
    await notifCol.insertOne({
      recipientUsername: notif.fromUsername,
      type: "pin_confirmed",
      title: `@${authorUsername} approved your update note`,
      body: notif.note
        ? `Approved note: "${notif.note}"`
        : "Your route update suggestion was approved (+3 trust).",
      pinId: notif.pinId,
      fromUsername: authorUsername.toLowerCase(),
      read: false,
      createdAt: now,
      expireAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
    });
  }

  return {
    ok: true,
    notification: {
      id: String(notif._id),
      recipientUsername: notif.recipientUsername,
      type: notif.type,
      title: notif.title,
      body: notif.body,
      pinId: notif.pinId,
      fromUsername: notif.fromUsername,
      note: notif.note ?? null,
      requestStatus: nextStatus,
      read: true,
      createdAt: notif.createdAt.toISOString(),
    },
  };
}

export async function getUserProfile(
  username: string,
  viewerUsername?: string
): Promise<{ user: PublicUser; pins: PinDTO[]; recentPins: PinDTO[] }> {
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
    .limit(25)
    .toArray();

  const recentPins = await hydratePins(pinDocs, viewerUsername);
  return {
    user: toPublicUser(userDoc, followersCount),
    pins: recentPins,
    recentPins,
  };
}

function toChatMessageDTO(d: ChatMessageDoc): ChatMessageDTO {
  return {
    id: String(d._id),
    citySlug: d.citySlug,
    authorUsername: d.authorUsername,
    authorTier: d.authorTier,
    message: d.message,
    pinId: d.pinId ?? null,
    pinSummary: d.pinSummary ?? null,
    ...(d.imageDataUrl ? { imageDataUrl: d.imageDataUrl } : {}),
    ...(d.mentions && d.mentions.length > 0 ? { mentions: d.mentions } : {}),
    ...(d.replyTo ? { replyTo: d.replyTo } : {}),
    ...(d.sharedLocation ? { sharedLocation: d.sharedLocation } : {}),
    ...(d.sharedPin ? { sharedPin: d.sharedPin } : {}),
    createdAt: d.createdAt.toISOString(),
    expireAt: d.expireAt.toISOString(),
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

  return docs.reverse().map(toChatMessageDTO);
}

export interface PostChatMessageOptions {
  pinId?: string | null;
  sharedPinId?: string | null;
  replyToId?: string | null;
  imageDataUrl?: string | null;
  mentions?: string[];
  sharedLocation?: { lat: number; lng: number; label: string } | null;
}

function formatPinFareLabel(pin: PinDoc): string | null {
  if (typeof pin.fareMinEtb === "number" && typeof pin.fareMaxEtb === "number") {
    return pin.fareMinEtb === pin.fareMaxEtb
      ? `${pin.fareMinEtb} ETB`
      : `${pin.fareMinEtb}-${pin.fareMaxEtb} ETB`;
  }
  if (typeof pin.fareMinEtb === "number") return `${pin.fareMinEtb} ETB`;
  if (typeof pin.fareMaxEtb === "number") return `${pin.fareMaxEtb} ETB`;
  return null;
}

export async function postChatMessage(
  user: UserDoc,
  citySlug: string,
  rawMessage: string,
  pinIdOrOptions?: string | null | PostChatMessageOptions
): Promise<ChatMessageDTO> {
  await ensureSeeded();

  const now = new Date();
  const access = resolveUserTrialAndPlan(user, now);
  if (!access.unlocked) {
    throw new HttpError(
      403,
      "14-day chat trial ended. Upgrade to 1-Year Pro to unlock chat.",
      "CHAT_LOCKED"
    );
  }

  const city = getCityByNameOrSlug(citySlug || "addis-ababa");
  if (!city) {
    throw new HttpError(400, `Unknown city: ${citySlug}`);
  }

  const opts: PostChatMessageOptions =
    typeof pinIdOrOptions === "string"
      ? { pinId: pinIdOrOptions }
      : pinIdOrOptions ?? {};

  const message = (rawMessage ?? "").trim();
  if (message.length > 280) {
    throw new HttpError(400, "Message must be at most 280 characters");
  }

  // Validate optional imageDataUrl
  let cleanImageDataUrl: string | null = null;
  if (typeof opts.imageDataUrl === "string" && opts.imageDataUrl.trim().length > 0) {
    const trimmed = opts.imageDataUrl.trim();
    if (trimmed.length > MAX_PHOTO_DATA_URL_LENGTH || !PHOTO_DATA_URL_RE.test(trimmed)) {
      throw new HttpError(
        400,
        "Invalid imageDataUrl: must be a compressed jpeg/png/webp base64 data URL under 260KB"
      );
    }
    cleanImageDataUrl = trimmed;
  }

  // Validate optional sharedLocation
  let cleanSharedLocation: ChatSharedLocation | null = null;
  if (opts.sharedLocation) {
    const lat = Number(opts.sharedLocation.lat);
    const lng = Number(opts.sharedLocation.lng);
    const label = String(opts.sharedLocation.label ?? "").trim().slice(0, 120);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      throw new HttpError(400, "Invalid sharedLocation coordinates");
    }
    cleanSharedLocation = {
      lat,
      lng,
      label: label || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    };
  }

  const db = await getDb();
  const chatCol = db.collection<ChatMessageDoc>("chat_messages");

  const recent = await chatCol.findOne({
    authorUsername: user.username,
    createdAt: { $gt: new Date(now.getTime() - CHAT_COOLDOWN_MS) },
  });
  if (recent) {
    throw new HttpError(429, "Please wait 3 seconds before sending another message");
  }

  // Resolve optional shared pin
  const targetPinId = opts.sharedPinId ?? opts.pinId ?? null;
  let resolvedPinId: string | null = null;
  let pinSummary: string | null = null;
  let sharedPin: ChatSharedPin | null = null;
  if (targetPinId && ObjectId.isValid(targetPinId)) {
    const pin = await db.collection<PinDoc>("pins").findOne({
      $and: [{ _id: new ObjectId(targetPinId) }, activePinFilter(now)],
    });
    if (pin) {
      resolvedPinId = String(pin._id);
      pinSummary = `${pin.fromPlace} -> ${pin.toPlace} (${pin.landmark})`;
      sharedPin = {
        id: resolvedPinId,
        fromPlace: pin.fromPlace,
        toPlace: pin.toPlace,
        transportType: pin.transportType,
        fareLabel: formatPinFareLabel(pin),
      };
    }
  }

  const hasAttachment = Boolean(cleanImageDataUrl || cleanSharedLocation || sharedPin);
  if (!message && !hasAttachment) {
    throw new HttpError(400, "Message must be between 1 and 280 characters");
  }

  // Resolve optional replyTo snippet
  let replyTo: ChatReplySnippet | null = null;
  if (opts.replyToId && ObjectId.isValid(opts.replyToId)) {
    const parentMsg = await chatCol.findOne({
      _id: new ObjectId(opts.replyToId),
      expireAt: { $gt: now },
    });
    if (parentMsg) {
      replyTo = {
        id: String(parentMsg._id),
        username: parentMsg.authorUsername,
        text: parentMsg.message
          ? parentMsg.message.slice(0, 140)
          : parentMsg.imageDataUrl
            ? "[Photo]"
            : parentMsg.sharedLocation
              ? `[Location: ${parentMsg.sharedLocation.label}]`
              : "[Pin]",
      };
    }
  }

  // Validate mentions: user can ONLY mention users they follow
  const candidateMentions = new Set<string>();
  if (Array.isArray(opts.mentions)) {
    for (const m of opts.mentions) {
      const clean = String(m ?? "").trim().replace(/^@+/, "").toLowerCase();
      if (/^[a-z0-9_]{3,24}$/.test(clean) && clean !== user.username) {
        candidateMentions.add(clean);
      }
    }
  }
  for (const match of message.matchAll(/@([a-zA-Z0-9_]{3,24})/g)) {
    const clean = match[1].toLowerCase();
    if (clean !== user.username) {
      candidateMentions.add(clean);
    }
  }

  let validatedMentions: string[] = [];
  if (candidateMentions.size > 0) {
    const followDocs = await db
      .collection<FollowDoc>("follows")
      .find({
        followerUsername: user.username,
        targetType: "user",
        targetValue: { $in: Array.from(candidateMentions).slice(0, 20) },
      })
      .toArray();
    validatedMentions = Array.from(
      new Set(followDocs.map((f) => f.targetValue))
    ).slice(0, 10);
  }

  const expireAt = new Date(now.getTime() + CHAT_TTL_MS);
  const isProActive = resolveUserTrialAndPlan(user, now).plan === "pro";
  const doc: Omit<ChatMessageDoc, "_id"> = {
    citySlug: city.slug,
    authorUsername: user.username,
    authorTier: computeUserTier(user.trustScore, isProActive),
    message,
    pinId: resolvedPinId,
    pinSummary,
    ...(cleanImageDataUrl ? { imageDataUrl: cleanImageDataUrl } : {}),
    ...(validatedMentions.length > 0 ? { mentions: validatedMentions } : {}),
    ...(replyTo ? { replyTo } : {}),
    ...(cleanSharedLocation ? { sharedLocation: cleanSharedLocation } : {}),
    ...(sharedPin ? { sharedPin } : {}),
    createdAt: now,
    expireAt,
  };

  const res = await chatCol.insertOne(doc);
  return toChatMessageDTO({ ...doc, _id: res.insertedId });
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

  const computeMedian = (values: number[]): number | null => {
    if (values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) {
      return sorted[mid];
    }
    return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
  };

  const typicalMinEtb = mins.length > 0 ? Math.min(...mins) : null;
  const typicalMaxEtb = maxs.length > 0 ? Math.max(...maxs) : null;
  const medianMinEtb = computeMedian(mins);
  const medianMaxEtb = computeMedian(maxs);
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
    medianMinEtb,
    medianMaxEtb,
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

const MAX_SAVED_COMMUTES = 5;

function toSavedCommuteDTO(doc: SavedCommuteDoc): SavedCommuteDTO {
  return {
    id: String(doc._id),
    username: doc.username,
    label: doc.label,
    fromPlace: doc.fromPlace,
    toPlace: doc.toPlace,
    city: doc.city,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function listSavedCommutes(
  username: string
): Promise<SavedCommuteDTO[]> {
  const normalized = username?.trim().toLowerCase();
  if (!normalized) {
    throw new HttpError(400, "username is required");
  }
  const db = await getDb();
  const docs = await db
    .collection<SavedCommuteDoc>("saved_commutes")
    .find({ username: normalized })
    .sort({ createdAt: -1 })
    .limit(MAX_SAVED_COMMUTES)
    .toArray();
  return docs.map(toSavedCommuteDTO);
}

export async function createSavedCommute(
  user: UserDoc,
  input: { label: string; fromPlace: string; toPlace: string; city?: string }
): Promise<SavedCommuteDTO> {
  const label = input.label?.trim();
  const fromPlace = input.fromPlace?.trim();
  const toPlace = input.toPlace?.trim();
  const city = input.city?.trim() || user.city || "Addis Ababa";

  if (!label || label.length > 50) {
    throw new HttpError(400, "label is required (1-50 characters)");
  }
  if (!fromPlace || fromPlace.length > 80) {
    throw new HttpError(400, "fromPlace is required (1-80 characters)");
  }
  if (!toPlace || toPlace.length > 80) {
    throw new HttpError(400, "toPlace is required (1-80 characters)");
  }
  if (city.length > 50) {
    throw new HttpError(400, "city must be at most 50 characters");
  }

  const db = await getDb();
  const col = db.collection<SavedCommuteDoc>("saved_commutes");
  const existingCount = await col.countDocuments({ username: user.username });
  if (existingCount >= MAX_SAVED_COMMUTES) {
    throw new HttpError(
      400,
      `Maximum ${MAX_SAVED_COMMUTES} saved commutes allowed per user`
    );
  }

  const now = new Date();
  const doc: Omit<SavedCommuteDoc, "_id"> = {
    username: user.username,
    label,
    fromPlace,
    toPlace,
    city,
    createdAt: now,
  };
  const res = await col.insertOne(doc);
  return toSavedCommuteDTO({ ...doc, _id: res.insertedId });
}

export async function deleteSavedCommute(
  user: UserDoc,
  commuteId: string
): Promise<{ ok: boolean; id: string }> {
  if (!ObjectId.isValid(commuteId)) {
    throw new HttpError(400, "Invalid commute id");
  }
  const db = await getDb();
  const res = await db
    .collection<SavedCommuteDoc>("saved_commutes")
    .deleteOne({ _id: new ObjectId(commuteId), username: user.username });
  if (res.deletedCount === 0) {
    throw new HttpError(404, "Saved commute not found");
  }
  return { ok: true, id: commuteId };
}

export async function deleteChatMessage(
  user: UserDoc,
  messageId: string
): Promise<{ deleted: true; id: string }> {
  if (!ObjectId.isValid(messageId)) {
    throw new HttpError(400, "Invalid message ID");
  }
  const db = await getDb();
  const col = db.collection<ChatMessageDoc>("chat_messages");
  const existing = await col.findOne({ _id: new ObjectId(messageId) });
  if (!existing) {
    throw new HttpError(404, "Message not found");
  }
  if (existing.authorUsername.toLowerCase() !== user.username.toLowerCase()) {
    throw new HttpError(403, "You can only delete your own messages");
  }
  await col.deleteOne({ _id: existing._id });
  return { deleted: true, id: messageId };
}
