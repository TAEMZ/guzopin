export type UserTier =
  | "New Commuter"
  | "Regular"
  | "Trusted Guide"
  | "City Navigator";

export type PinKind = "permanent" | "live_alert";

export type TransportType =
  | "minibus"
  | "anbessa_bus"
  | "sheger_bus"
  | "bajaj"
  | "lada"
  | "light_rail"
  | "ride"
  | "feres"
  | "yango"
  | "ride_spot"
  | "intercity_bus";

export type TimeWindow = "morning" | "daytime" | "evening" | "late_night";

export type LiveAlertType =
  | "long_queue"
  | "no_taxis"
  | "fast_moving"
  | "roadblock_detour"
  | "fare_surge";

export type ReactionType = "like" | "dislike" | "still_here";

export type QueueStatus = "no_line" | "moving" | "long_queue" | "no_taxis";

export type FareVerdict = "fair" | "overpriced";

export type WeatherTag = "normal" | "night" | "rain";

export type AppLang = "en" | "am";
export type ThemeMode = "light" | "dark";

export interface CityHub {
  name: string;
  nameAm: string;
  lat: number;
  lng: number;
}

export interface CityDTO {
  slug: string;
  name: string;
  nameAm: string;
  region: string;
  center: {
    lat: number;
    lng: number;
  };
  defaultZoom: number;
  defaultRadiusMeters: number;
  hubs: CityHub[];
}

export type UserPlan = "free" | "pro";

export interface ChatAccessInfo {
  unlocked: boolean;
  reason: "trial" | "pro" | "trial_expired" | "unauthenticated";
  trialEndsAt: string | null;
  proExpiresAt: string | null;
  plan: UserPlan;
}

export interface SubscriptionCheckoutResponse {
  checkoutUrl: string;
  txRef: string;
  mode: "chapa_testnet" | "sandbox_sim";
  amountEtb: number;
}

export interface SubscriptionVerifyResponse {
  verified: boolean;
  alreadyVerified?: boolean;
  txRef: string;
  plan: UserPlan;
  user: PublicUser;
}

export interface PublicUser {
  username: string;
  displayName: string;
  city: string;
  preferredLang?: AppLang;
  trustScore: number;
  tier: UserTier;
  plan: UserPlan;
  trialEndsAt: string;
  proExpiresAt?: string | null;
  chatUnlocked: boolean;
  points: number;
  stats: {
    pinsCreated: number;
    likesReceived: number;
    dislikesReceived: number;
  };
  followersCount?: number;
  createdAt: string;
}

export interface PinDTO {
  id: string;
  kind: PinKind;
  citySlug?: string;
  routeScope?: "intracity" | "intercity";
  parentPinId?: string | null;
  authorUsername: string;
  authorTrustScore: number;
  authorTier: UserTier;
  location: {
    type: "Point";
    coordinates: [number, number]; // [lng, lat]
  };
  distanceMeters?: number;
  routeDistanceMeters?: number;
  fromPlace: string;
  toPlace: string;
  landmark: string;
  transportType: TransportType;
  fareMinEtb: number | null;
  fareMaxEtb: number | null;
  timeWindows: TimeWindow[];
  lastTaxiTime?: string | null;
  wellLitNight: boolean;
  alertType?: LiveAlertType | null;
  queueStatus?: QueueStatus;
  queueUpdatedAt?: string;
  weatherTag?: WeatherTag;
  fairCount?: number;
  overpricedCount?: number;
  photoDataUrl?: string;
  landmarkTags?: string[];
  likesCount: number;
  dislikesCount: number;
  score: number;
  lastConfirmedAt: string;
  expireAt?: string | null;
  myReaction?: ReactionType | null;
  isReverse?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationDTO {
  id: string;
  recipientUsername: string;
  type: "followed_user_pin" | "followed_route_pin" | "pin_confirmed" | "update_request";
  title: string;
  body: string;
  pinId: string;
  fromUsername: string;
  note?: string | null;
  requestStatus?: "pending" | "approved" | "dismissed" | null;
  read: boolean;
  createdAt: string;
}

export interface ChatReplySnippet {
  id: string;
  username: string;
  text: string;
}

export interface ChatSharedLocation {
  lat: number;
  lng: number;
  label: string;
}

export interface ChatSharedPin {
  id: string;
  fromPlace: string;
  toPlace: string;
  transportType: TransportType;
  fareLabel?: string | null;
}

export interface ChatMessageDTO {
  id: string;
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
  createdAt: string;
  expireAt: string;
}

export interface FareEstimateDTO {
  citySlug: string;
  fromPlace: string;
  toPlace: string;
  transportType: TransportType | "all";
  sampleCount: number;
  typicalMinEtb: number | null;
  typicalMaxEtb: number | null;
  medianMinEtb: number | null;
  medianMaxEtb: number | null;
  avgFareEtb: number | null;
  surgeDetected: boolean;
}

export interface AppReleaseInfo {
  version: string;
  versionCode: number;
  buildDate: string;
  sizeBytes: number | null;
  downloadUrl: string;
  githubReleaseUrl: string;
  releaseNotes: string;
  available: boolean;
}

export interface GeocodeResult {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  provider: "gebeta" | "osm" | "local";
}

export interface TransferRouteDTO {
  transferHub: string;
  leg1: PinDTO;
  leg2: PinDTO;
  combinedFareMinEtb: number | null;
  combinedFareMaxEtb: number | null;
}

export interface MultiLegRouteDTO {
  legs: PinDTO[];
  hubs: string[];
  totalHops: number;
  totalDistanceKm?: number | null;
  combinedFareMinEtb: number | null;
  combinedFareMaxEtb: number | null;
}

export interface RouteLegGeometry {
  coordinates: [number, number][]; // [lng, lat] GeoJSON pairs
  distanceMeters: number;
  durationSeconds?: number;
  provider: "gebeta" | "osrm" | "straight";
}

export interface RouteGeometryResponse {
  legs: RouteLegGeometry[];
  totalDistanceMeters: number;
  totalDurationSeconds?: number;
}

export interface AiActionDTO {
  type: "show_route" | "open_pin_modal" | "open_chat" | "open_city_picker" | "focus_pin";
  label: string;
  pinIds?: string[];
  from?: string;
  to?: string;
  landmark?: string;
  transportType?: string;
  fareMinEtb?: number;
  fareMaxEtb?: number;
  lat?: number;
  lng?: number;
}

export interface AiMessageDTO {
  id: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  toolsUsed?: string[];
  toolTrace?: Array<{ tool: string; summary: string }>;
  actions?: unknown[];
  createdAt: string;
}

export interface AiConversationDTO {
  id: string;
  username: string;
  citySlug: string;
  title: string;
  lastMessagePreview: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RouteSuggestionResult {
  from: string;
  to: string;
  directPins: PinDTO[];
  transferHubs: {
    hubName: string;
    firstLegPins: PinDTO[];
    secondLegPins: PinDTO[];
  }[];
  transferRoutes?: TransferRouteDTO[];
  multiLegRoutes?: MultiLegRouteDTO[];
}

export interface SavedCommuteDTO {
  id: string;
  username: string;
  label: string;
  fromPlace: string;
  toPlace: string;
  city: string;
  createdAt: string;
}

export function computeUserTier(
  trustScore: number,
  isProActive = false
): UserTier {
  if (isProActive || trustScore >= 250) return "City Navigator";
  if (trustScore >= 100) return "Trusted Guide";
  if (trustScore >= 60) return "Regular";
  return "New Commuter";
}

export function normalizePlaceKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\bkillo\b/g, "kilo");
}

export function toRouteFollowKey(fromPlace: string, toPlace: string): string {
  return `${fromPlace.trim()}->${toPlace.trim()}`;
}
