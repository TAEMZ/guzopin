import type {
  AppLang,
  LiveAlertType,
  PinDTO,
  QueueStatus,
  ThemeMode,
  TransportType,
  UserPlan,
  UserTier,
} from "./types";

export const ADDIS_CENTER: [number, number] = [38.7469, 9.025]; // [lng, lat]

export const TRANSPORT_META: Record<
  TransportType,
  { label: string; shortLabel: string; color: string; bg: string }
> = {
  minibus: {
    label: "Minibus",
    shortLabel: "Minibus",
    color: "var(--minibus-cobalt)",
    bg: "var(--bg-subtle)",
  },
  anbessa_bus: {
    label: "Anbessa Bus",
    shortLabel: "Anbessa",
    color: "var(--anbessa-amber)",
    bg: "var(--bg-subtle)",
  },
  sheger_bus: {
    label: "Sheger Bus",
    shortLabel: "Sheger",
    color: "var(--minibus-cobalt)",
    bg: "var(--bg-subtle)",
  },
  bajaj: {
    label: "Bajaj",
    shortLabel: "Bajaj",
    color: "var(--confirm-pine)",
    bg: "var(--bg-subtle)",
  },
  lada: {
    label: "Lada Taxi",
    shortLabel: "Lada",
    color: "var(--text-primary)",
    bg: "var(--bg-subtle)",
  },
  light_rail: {
    label: "Light Rail",
    shortLabel: "Rail",
    color: "var(--minibus-cobalt)",
    bg: "var(--bg-subtle)",
  },
  ride: {
    label: "RIDE",
    shortLabel: "RIDE",
    color: "#16A34A",
    bg: "var(--bg-subtle)",
  },
  feres: {
    label: "Feres",
    shortLabel: "Feres",
    color: "#059669",
    bg: "var(--bg-subtle)",
  },
  yango: {
    label: "Yango",
    shortLabel: "Yango",
    color: "#EF4444",
    bg: "var(--bg-subtle)",
  },
  ride_spot: {
    label: "Ride Spot",
    shortLabel: "Ride",
    color: "var(--text-primary)",
    bg: "var(--bg-subtle)",
  },
  intercity_bus: {
    label: "Intercity Bus",
    shortLabel: "Intercity",
    color: "var(--intercity-teal)",
    bg: "var(--bg-subtle)",
  },
};

export const LIVE_ALERT_META: Record<
  LiveAlertType,
  { label: string; detail: string; color: string; bg: string }
> = {
  long_queue: {
    label: "Long queue",
    detail: "30m+ line right now",
    color: "var(--anbessa-amber)",
    bg: "var(--bg-subtle)",
  },
  no_taxis: {
    label: "No taxis",
    detail: "No taxis available here",
    color: "var(--signal-crimson)",
    bg: "var(--bg-subtle)",
  },
  fast_moving: {
    label: "Fast moving",
    detail: "Empty taxis, instant boarding",
    color: "var(--confirm-pine)",
    bg: "var(--bg-subtle)",
  },
  roadblock_detour: {
    label: "Roadblock / Detour",
    detail: "Moved 100m due to roadblock",
    color: "var(--signal-crimson)",
    bg: "var(--bg-subtle)",
  },
  fare_surge: {
    label: "Fare surge",
    detail: "Higher fare right now",
    color: "var(--anbessa-amber)",
    bg: "var(--bg-subtle)",
  },
};

export const QUEUE_STATUS_META: Record<
  QueueStatus,
  { color: string }
> = {
  no_line: { color: "var(--confirm-pine)" },
  moving: { color: "#2563EB" },
  long_queue: { color: "var(--anbessa-amber)" },
  no_taxis: { color: "var(--signal-crimson)" },
};

export const QUEUE_STATUS_ORDER: QueueStatus[] = [
  "no_line",
  "moving",
  "long_queue",
  "no_taxis",
];

export function formatRelativeTime(isoDate: string | undefined | null): string {
  if (!isoDate) return "Just now";
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function formatDistance(meters?: number): string | null {
  if (meters === undefined || meters === null || Number.isNaN(meters)) return null;
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatFareEtb(minEtb: number | null, maxEtb: number | null): string | null {
  if (minEtb == null && maxEtb == null) return null;
  if (minEtb != null && maxEtb != null && minEtb !== maxEtb) {
    return `${minEtb}-${maxEtb} ETB`;
  }
  const val = minEtb ?? maxEtb;
  return `${val} ETB`;
}

export function getPinAccentColor(pin: PinDTO): string {
  if (pin.kind === "live_alert" && pin.alertType) {
    return LIVE_ALERT_META[pin.alertType]?.color ?? "var(--anbessa-amber)";
  }
  return TRANSPORT_META[pin.transportType]?.color ?? "var(--minibus-cobalt)";
}

export function getTierColor(tier: UserTier): string {
  switch (tier) {
    case "City Navigator":
      return "var(--confirm-pine)";
    case "Trusted Guide":
      return "var(--minibus-cobalt)";
    case "Regular":
      return "var(--anbessa-amber)";
    default:
      return "var(--text-secondary)";
  }
}

export interface StoredAuth {
  username: string;
  displayName: string;
  city: string;
  preferredLang?: AppLang;
  deviceToken: string;
  trustScore: number;
  tier: UserTier;
  plan?: UserPlan;
  trialEndsAt?: string;
  proExpiresAt?: string | null;
  chatUnlocked?: boolean;
  points?: number;
}

export const AUTH_STORAGE_KEY = "guzopin_auth";
export const LANG_STORAGE_KEY = "guzopin_lang";
export const THEME_STORAGE_KEY = "guzopin_theme";
export const ETH_CAL_STORAGE_KEY = "guzopin_eth_calendar";
export const CITY_STORAGE_KEY = "guzopin_city_slug";
export const PIN_HERE_DISMISSED_KEY = "guzopin_pin_here_dismissed";
export const ONBOARDING_DONE_KEY = "guzopin_onboarding_done_v1";

export function loadStoredAuth(): StoredAuth | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAuth;
    if (!parsed.username || !parsed.deviceToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredAuth(auth: StoredAuth | null): void {
  if (typeof window === "undefined") return;
  if (!auth) {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
}

export function loadStoredLang(): AppLang {
  if (typeof window === "undefined") return "en";
  const val = window.localStorage.getItem(LANG_STORAGE_KEY);
  return val === "am" ? "am" : "en";
}

export function saveStoredLang(lang: AppLang): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LANG_STORAGE_KEY, lang);
}

export function loadStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  const val = window.localStorage.getItem(THEME_STORAGE_KEY);
  return val === "dark" ? "dark" : "light";
}

export function saveStoredTheme(theme: ThemeMode): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(THEME_STORAGE_KEY, theme);
}

export function loadStoredEthCalendar(): boolean {
  if (typeof window === "undefined") return true;
  const val = window.localStorage.getItem(ETH_CAL_STORAGE_KEY);
  if (val === "false") return false;
  return true; // Default ON
}

export function saveStoredEthCalendar(enabled: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ETH_CAL_STORAGE_KEY, enabled ? "true" : "false");
}

export function loadStoredCitySlug(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(CITY_STORAGE_KEY);
}

export function saveStoredCitySlug(slug: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CITY_STORAGE_KEY, slug);
}

export function loadPinHereDismissed(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(PIN_HERE_DISMISSED_KEY) === "true";
}

export function savePinHereDismissed(): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(PIN_HERE_DISMISSED_KEY, "true");
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
