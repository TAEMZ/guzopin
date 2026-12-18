import type {
  AiConversationDTO,
  AiMessageDTO,
  AppLang,
  AppReleaseInfo,
  ChatAccessInfo,
  ChatMessageDTO,
  ChatReplySnippet,
  ChatSharedLocation,
  ChatSharedPin,
  CityDTO,
  FareEstimateDTO,
  FareVerdict,
  LiveAlertType,
  NotificationDTO,
  PinDTO,
  PinKind,
  PublicUser,
  QueueStatus,
  ReactionType,
  RouteGeometryResponse,
  RouteSuggestionResult,
  SavedCommuteDTO,
  SubscriptionCheckoutResponse,
  SubscriptionVerifyResponse,
  TimeWindow,
  TransferRouteDTO,
  TransportType,
  UserPlan,
  WeatherTag,
} from "./types";

export type {
  ChatAccessInfo,
  ChatReplySnippet,
  ChatSharedLocation,
  ChatSharedPin,
  FareVerdict,
  QueueStatus,
  SavedCommuteDTO,
  SubscriptionCheckoutResponse,
  SubscriptionVerifyResponse,
  TransferRouteDTO,
  UserPlan,
  WeatherTag,
};

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    const msg =
      typeof data.error === "string"
        ? data.error
        : typeof data.message === "string"
          ? data.message
          : `Request failed (${res.status})`;
    const code = typeof data.code === "string" ? data.code : undefined;
    throw new ApiError(msg, res.status, code);
  }

  return data as unknown as T;
}

export interface QuickAuthResponse {
  user: PublicUser;
  deviceToken: string;
}

export function quickAuth(payload: {
  username: string;
  passphrase?: string;
  displayName?: string;
  city?: string;
  deviceToken?: string;
  lat?: number;
  lng?: number;
  preferredLang?: AppLang;
}): Promise<QuickAuthResponse> {
  return requestJson<QuickAuthResponse>("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface UserProfileResponse {
  user: PublicUser;
  pins: PinDTO[];
  recentPins?: PinDTO[];
}

export function fetchUserProfile(username: string): Promise<UserProfileResponse> {
  return requestJson<UserProfileResponse>(
    `/api/users/${encodeURIComponent(username)}`
  );
}

export interface CitiesResponse {
  cities: CityDTO[];
  count: number;
  nearestCity: (CityDTO & { distanceKm: number }) | null;
  insideEthiopia: boolean | null;
}

export function fetchCities(
  lat?: number,
  lng?: number
): Promise<CitiesResponse> {
  const qs = new URLSearchParams();
  if (typeof lat === "number" && Number.isFinite(lat)) {
    qs.set("lat", String(lat));
  }
  if (typeof lng === "number" && Number.isFinite(lng)) {
    qs.set("lng", String(lng));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return requestJson<CitiesResponse>(`/api/cities${suffix}`);
}

export interface NearbyPinsParams {
  lat: number;
  lng: number;
  radius?: number;
  citySlug?: string;
  from?: string;
  to?: string;
  type?: TransportType | "bus" | "live_alert" | "all";
}

export function fetchNearbyPins(
  params: NearbyPinsParams,
  token?: string | null
): Promise<{ pins: PinDTO[] }> {
  const qs = new URLSearchParams({
    lat: String(params.lat),
    lng: String(params.lng),
    radius: String(params.radius ?? 8000),
  });
  if (params.citySlug) qs.set("citySlug", params.citySlug);
  if (params.from?.trim()) qs.set("from", params.from.trim());
  if (params.to?.trim()) qs.set("to", params.to.trim());
  if (params.type && params.type !== "all") {
    qs.set("type", params.type);
    if (params.type === "live_alert") {
      qs.set("kind", "live_alert");
    } else if (params.type !== "bus") {
      qs.set("transportType", params.type);
    }
  }
  return requestJson<{ pins: PinDTO[] }>(
    `/api/pins/nearby?${qs.toString()}`,
    {},
    token
  );
}

export function fetchPinById(
  pinId: string,
  token?: string | null
): Promise<{ pin: PinDTO }> {
  return requestJson<{ pin: PinDTO }>(
    `/api/pins/${encodeURIComponent(pinId)}`,
    {},
    token
  );
}

export function fetchRouteSuggestions(
  from: string,
  to: string,
  token?: string | null,
  citySlug?: string
): Promise<RouteSuggestionResult> {
  const qs = new URLSearchParams({ from: from.trim(), to: to.trim() });
  if (citySlug) qs.set("citySlug", citySlug);
  return requestJson<RouteSuggestionResult>(
    `/api/routes/suggest?${qs.toString()}`,
    {},
    token
  );
}

export function fetchFareEstimate(
  city: string,
  from: string,
  to: string,
  type?: TransportType | "all"
): Promise<FareEstimateDTO> {
  const qs = new URLSearchParams({
    city: city.trim(),
    from: from.trim(),
    to: to.trim(),
  });
  if (type && type !== "all") {
    qs.set("type", type);
  }
  return requestJson<FareEstimateDTO>(
    `/api/fares/estimate?${qs.toString()}`
  );
}

export interface CreatePinPayload {
  kind: PinKind;
  citySlug?: string;
  parentPinId?: string | null;
  lat: number;
  lng: number;
  fromPlace: string;
  toPlace: string;
  landmark: string;
  transportType: TransportType;
  fareMinEtb: number | null;
  fareMaxEtb: number | null;
  timeWindows: TimeWindow[];
  wellLitNight: boolean;
  alertType?: LiveAlertType | null;
  queueStatus?: QueueStatus;
  weatherTag?: WeatherTag;
  photoDataUrl?: string;
  landmarkTags?: string[];
  clientRequestId: string;
}

export function createPin(
  payload: CreatePinPayload,
  token: string
): Promise<{ pin: PinDTO }> {
  return requestJson<{ pin: PinDTO }>(
    "/api/pins",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    token
  );
}

export function reactToPin(
  pinId: string,
  type: ReactionType,
  token: string,
  options?: {
    queueStatus?: QueueStatus;
    fareVerdict?: FareVerdict;
  }
): Promise<{ pin: PinDTO }> {
  return requestJson<{ pin: PinDTO }>(
    `/api/pins/${encodeURIComponent(pinId)}/react`,
    {
      method: "POST",
      body: JSON.stringify({
        type,
        ...(options?.queueStatus ? { queueStatus: options.queueStatus } : {}),
        ...(options?.fareVerdict ? { fareVerdict: options.fareVerdict } : {}),
        clientRequestId:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random()}`,
      }),
    },
    token
  );
}

export interface FollowItemDTO {
  id: string;
  targetType: "user" | "route";
  targetValue: string;
  createdAt: string;
}

export interface FollowMutationResponse {
  followerUsername: string;
  targetType: "user" | "route";
  targetValue: string;
  following: boolean;
}

export function fetchFollows(
  token: string
): Promise<{ follows: FollowItemDTO[] }> {
  return requestJson<{ follows: FollowItemDTO[] }>("/api/follow", {}, token);
}

export function followTarget(
  targetType: "user" | "route",
  targetValue: string,
  token: string
): Promise<FollowMutationResponse> {
  return requestJson<FollowMutationResponse>(
    "/api/follow",
    {
      method: "POST",
      body: JSON.stringify({ targetType, targetValue }),
    },
    token
  );
}

export function unfollowTarget(
  targetType: "user" | "route",
  targetValue: string,
  token: string
): Promise<FollowMutationResponse> {
  return requestJson<FollowMutationResponse>(
    "/api/follow",
    {
      method: "DELETE",
      body: JSON.stringify({ targetType, targetValue }),
    },
    token
  );
}

export function fetchNotifications(
  token: string
): Promise<{ notifications: NotificationDTO[]; unreadCount: number }> {
  return requestJson<{ notifications: NotificationDTO[]; unreadCount: number }>(
    "/api/notifications",
    {},
    token
  );
}

export function markNotificationsRead(
  token: string,
  ids?: string[]
): Promise<{ modifiedCount: number }> {
  return requestJson<{ modifiedCount: number }>(
    "/api/notifications",
    {
      method: "PATCH",
      body: JSON.stringify(ids && ids.length > 0 ? { ids } : {}),
    },
    token
  );
}

export function updatePin(
  pinId: string,
  payload: {
    fromPlace?: string;
    toPlace?: string;
    landmark?: string;
    transportType?: PinDTO["transportType"];
    fareMinEtb?: number | null;
    fareMaxEtb?: number | null;
    lastTaxiTime?: string | null;
    wellLitNight?: boolean;
  },
  token: string
): Promise<{ pin: PinDTO }> {
  return requestJson<{ pin: PinDTO }>(
    `/api/pins/${encodeURIComponent(pinId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
    token
  );
}

export function deletePin(
  pinId: string,
  token: string
): Promise<{ deleted: boolean; id: string }> {
  return requestJson<{ deleted: boolean; id: string }>(
    `/api/pins/${encodeURIComponent(pinId)}`,
    {
      method: "DELETE",
    },
    token
  );
}

export function requestPinUpdateNote(
  pinId: string,
  note: string,
  token: string
): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>(
    `/api/pins/${encodeURIComponent(pinId)}/request-update`,
    {
      method: "POST",
      body: JSON.stringify({ note }),
    },
    token
  );
}

export function resolveUpdateRequest(
  id: string,
  action: "approve" | "dismiss",
  token: string
): Promise<{ ok: boolean; notification: NotificationDTO }> {
  return requestJson<{ ok: boolean; notification: NotificationDTO }>(
    "/api/notifications",
    {
      method: "PATCH",
      body: JSON.stringify({ id, action }),
    },
    token
  );
}

export type AiUiAction =
  | {
      type: "show_route";
      from: string;
      to: string;
      legs: PinDTO[];
      directPin?: PinDTO | null;
    }
  | {
      type: "focus_location";
      lat: number;
      lng: number;
      label: string;
      pin?: PinDTO | null;
    }
  | {
      type: "pin_created";
      pin: PinDTO;
    }
  | {
      type: "open_screen";
      screen: "chat" | "notifications" | "profile" | "cities" | "pin_modal" | "auth";
    }
  | {
      type: "switch_city";
      citySlug: string;
      name: string;
    };

export interface AiToolTrace {
  tool: string;
  summary: string;
}

export interface AiAssistantResponse {
  reply: string;
  actions: AiUiAction[];
  toolTrace?: AiToolTrace[];
  remaining: number;
  limit: number;
  conversationId?: string;
  conversationTitle?: string;
}

export function askAiAssistant(
  payload: {
    message: string;
    history: Array<{ role: "user" | "assistant"; content: string }>;
    conversationId?: string | null;
    citySlug: string;
    lat?: number;
    lng?: number;
    lang: AppLang;
  },
  token?: string | null
): Promise<AiAssistantResponse> {
  return requestJson<AiAssistantResponse>(
    "/api/ai/assistant",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    token
  );
}

export function fetchAiConversations(
  token?: string | null
): Promise<{ conversations: AiConversationDTO[] }> {
  return requestJson<{ conversations: AiConversationDTO[] }>(
    "/api/ai/conversations",
    {},
    token
  );
}

export function fetchAiConversationMessages(
  conversationId: string,
  token?: string | null
): Promise<{ conversation: AiConversationDTO; messages: AiMessageDTO[] }> {
  return requestJson<{ conversation: AiConversationDTO; messages: AiMessageDTO[] }>(
    `/api/ai/conversations/${encodeURIComponent(conversationId)}`,
    {},
    token
  );
}

export function deleteAiConversation(
  conversationId: string,
  token?: string | null
): Promise<{ deleted: true; id: string }> {
  return requestJson<{ deleted: true; id: string }>(
    `/api/ai/conversations/${encodeURIComponent(conversationId)}`,
    { method: "DELETE" },
    token
  );
}

export function deleteChatMessage(
  messageId: string,
  token?: string | null
): Promise<{ deleted: true; id: string }> {
  return requestJson<{ deleted: true; id: string }>(
    `/api/chat/${encodeURIComponent(messageId)}`,
    { method: "DELETE" },
    token
  );
}

export interface ChatMessagesResponse {
  messages: ChatMessageDTO[];
  count: number;
  citySlug: string;
  chatAccess?: ChatAccessInfo;
}

export function fetchChatMessages(
  city: string,
  limit = 40,
  token?: string | null
): Promise<ChatMessagesResponse> {
  const qs = new URLSearchParams({
    city: city.trim(),
    limit: String(limit),
  });
  return requestJson<ChatMessagesResponse>(
    `/api/chat?${qs.toString()}`,
    {},
    token
  );
}

export interface PostChatOptions {
  pinId?: string | null;
  sharedPinId?: string | null;
  replyToId?: string | null;
  imageDataUrl?: string | null;
  mentions?: string[];
  sharedLocation?: ChatSharedLocation | null;
}

export function postChatMessage(
  city: string,
  message: string,
  token: string,
  pinIdOrOptions?: string | null | PostChatOptions
): Promise<{ message: ChatMessageDTO }> {
  const opts: PostChatOptions =
    typeof pinIdOrOptions === "string"
      ? { pinId: pinIdOrOptions }
      : pinIdOrOptions ?? {};

  return requestJson<{ message: ChatMessageDTO }>(
    "/api/chat",
    {
      method: "POST",
      body: JSON.stringify({
        citySlug: city.trim(),
        message,
        pinId: opts.pinId ?? null,
        ...(opts.sharedPinId ? { sharedPinId: opts.sharedPinId } : {}),
        ...(opts.replyToId ? { replyToId: opts.replyToId } : {}),
        ...(opts.imageDataUrl ? { imageDataUrl: opts.imageDataUrl } : {}),
        ...(opts.mentions && opts.mentions.length > 0
          ? { mentions: opts.mentions }
          : {}),
        ...(opts.sharedLocation ? { sharedLocation: opts.sharedLocation } : {}),
      }),
    },
    token
  );
}

export function startProCheckout(
  token: string,
  phoneNumber?: string
): Promise<SubscriptionCheckoutResponse> {
  const trimmedPhone = phoneNumber?.trim();
  return requestJson<SubscriptionCheckoutResponse>(
    "/api/subscription/checkout",
    {
      method: "POST",
      body: JSON.stringify(
        trimmedPhone ? { phoneNumber: trimmedPhone } : {}
      ),
    },
    token
  );
}

export function verifyProSubscription(
  txRef: string,
  token?: string | null
): Promise<SubscriptionVerifyResponse> {
  return requestJson<SubscriptionVerifyResponse>(
    "/api/subscription/verify",
    {
      method: "POST",
      body: JSON.stringify({ txRef }),
    },
    token
  );
}

export function fetchLatestApk(): Promise<AppReleaseInfo> {
  return requestJson<AppReleaseInfo>("/api/app/latest");
}

export function fetchVapidPublicKey(): Promise<{
  publicKey: string | null;
  configured: boolean;
}> {
  return requestJson<{ publicKey: string | null; configured: boolean }>(
    "/api/push/vapid-public-key"
  );
}

export function subscribePush(
  subscription: {
    endpoint: string;
    keys: {
      p256dh: string;
      auth: string;
    };
  },
  token: string
): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>(
    "/api/push/subscribe",
    {
      method: "POST",
      body: JSON.stringify(subscription),
    },
    token
  );
}

export function unsubscribePush(
  endpoint: string,
  token: string
): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>(
    "/api/push/subscribe",
    {
      method: "DELETE",
      body: JSON.stringify({ endpoint }),
    },
    token
  );
}

export function fetchCommutes(
  username: string
): Promise<{ commutes: SavedCommuteDTO[] }> {
  const qs = new URLSearchParams({ username: username.trim() });
  return requestJson<{ commutes: SavedCommuteDTO[] }>(
    `/api/commutes?${qs.toString()}`
  );
}

export function saveCommute(
  payload: {
    username: string;
    deviceToken?: string;
    label: string;
    fromPlace: string;
    toPlace: string;
    city: string;
  },
  token?: string | null
): Promise<{ commute: SavedCommuteDTO }> {
  return requestJson<{ commute: SavedCommuteDTO }>(
    "/api/commutes",
    {
      method: "POST",
      body: JSON.stringify({
        ...payload,
        ...(token && !payload.deviceToken ? { deviceToken: token } : {}),
      }),
    },
    token
  );
}

export function deleteCommute(
  id: string,
  username: string,
  token: string
): Promise<{ ok: boolean; id: string }> {
  const qs = new URLSearchParams({
    id,
    username: username.trim(),
    deviceToken: token,
  });
  return requestJson<{ ok: boolean; id: string }>(
    `/api/commutes?${qs.toString()}`,
    {
      method: "DELETE",
    },
    token
  );
}

export function fetchRouteGeometry(
  waypoints: [number, number][] // [lat, lng]
): Promise<RouteGeometryResponse> {
  const encoded = waypoints.map(([la, lo]) => `${la},${lo}`).join(";");
  return requestJson<RouteGeometryResponse>(
    `/api/routes/geometry?waypoints=${encodeURIComponent(encoded)}`
  );
}
