"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  ExternalLink,
  HelpCircle,
  LayoutGrid,
  LocateFixed,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  User,
  X,
} from "lucide-react";
import {
  toRouteFollowKey,
  type AppLang,
  type CityDTO,
  type FareVerdict,
  type NotificationDTO,
  type PinDTO,
  type QueueStatus,
  type ReactionType,
  type RouteGeometryResponse,
  type RouteSuggestionResult,
  type SavedCommuteDTO,
  type SubscriptionCheckoutResponse,
  type ThemeMode,
} from "@/lib/types";
import {
  ETHIOPIAN_CITIES,
  findNearestCity,
  getCityBySlug,
  isInsideEthiopia,
} from "@/lib/cities";
import {
  createPin,
  deleteCommute,
  deletePin,
  fetchCities,
  fetchCommutes,
  fetchFollows,
  fetchLatestApk,
  fetchNearbyPins,
  fetchNotifications,
  fetchPinById,
  fetchRouteGeometry,
  fetchRouteSuggestions,
  fetchVapidPublicKey,
  followTarget,
  markNotificationsRead,
  reactToPin,
  requestPinUpdateNote,
  resolveUpdateRequest,
  saveCommute,
  startProCheckout,
  subscribePush,
  unfollowTarget,
  updatePin,
  verifyProSubscription,
  type CreatePinPayload,
  type AiUiAction,
} from "@/lib/api";
import { AiNavigatorDrawer } from "@/components/AiNavigatorDrawer";
import { getStrings } from "@/lib/i18n";
import {
  ONBOARDING_DONE_KEY,
  loadPinHereDismissed,
  loadStoredAuth,
  loadStoredCitySlug,
  loadStoredEthCalendar,
  loadStoredLang,
  loadStoredTheme,
  savePinHereDismissed,
  saveStoredAuth,
  saveStoredCitySlug,
  saveStoredEthCalendar,
  saveStoredLang,
  saveStoredTheme,
  urlBase64ToUint8Array,
  type StoredAuth,
} from "@/lib/ui-helpers";
import { TransitMap, type NearestTerminalLabel } from "./TransitMap";
import { PinDetailSheet, type MobileSheetState } from "./PinDetailSheet";
import { QuickPostModal } from "./QuickPostModal";
import { AuthAndProfileModal } from "./AuthAndProfileModal";
import { NotificationsDrawer } from "./NotificationsDrawer";
import { CityPickerModal } from "./CityPickerModal";
import { ChatDrawer } from "./ChatDrawer";
import { OnboardingModal } from "./OnboardingModal";
import { ProBenefitsModal } from "./ProBenefitsModal";
import { FeatureTourOverlay } from "./FeatureTourOverlay";
import { PlaceAutocompleteInput } from "./PlaceAutocompleteInput";

const TOUR_DONE_KEY = "guzopin_tour_done";

type FilterChip =
  | "all"
  | "minibus"
  | "anbessa_bus"
  | "sheger_bus"
  | "bajaj"
  | "lada"
  | "light_rail"
  | "intercity_bus"
  | "ride"
  | "feres"
  | "yango"
  | "ride_spot"
  | "live_alert";

const FILTER_IDS: FilterChip[] = [
  "all",
  "minibus",
  "anbessa_bus",
  "sheger_bus",
  "bajaj",
  "lada",
  "light_rail",
  "intercity_bus",
  "ride",
  "feres",
  "yango",
  "ride_spot",
  "live_alert",
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function computeDistanceMeters(
  a: [number, number],
  b: [number, number]
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function GuzoPinApp() {
  const [auth, setAuth] = useState<StoredAuth | null>(null);
  const [lang, setLang] = useState<AppLang>("en");
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [useEthCalendar, setUseEthCalendar] = useState<boolean>(true);

  const t = getStrings(lang);

  // Cities & GPS state
  const [cities, setCities] = useState<CityDTO[]>(ETHIOPIAN_CITIES);
  const [activeCity, setActiveCity] = useState<CityDTO>(ETHIOPIAN_CITIES[0]);
  const [nearestCitySlug, setNearestCitySlug] = useState<string | null>(null);
  const [gpsCoords, setGpsCoords] = useState<[number, number] | null>(null); // [lat, lng]
  const [showPinHerePrompt, setShowPinHerePrompt] = useState(false);

  // Pins & map state
  const [pins, setPins] = useState<PinDTO[]>([]);
  const [loadingPins, setLoadingPins] = useState(true);
  const [selectedPin, setSelectedPin] = useState<PinDTO | null>(null);
  const [center, setCenter] = useState<[number, number]>([
    ETHIOPIAN_CITIES[0].center.lng,
    ETHIOPIAN_CITIES[0].center.lat,
  ]);
  const [mapZoom, setMapZoom] = useState<number>(
    ETHIOPIAN_CITIES[0].defaultZoom
  );
  const [lastQueriedCenter, setLastQueriedCenter] = useState<[number, number]>([
    ETHIOPIAN_CITIES[0].center.lng,
    ETHIOPIAN_CITIES[0].center.lat,
  ]);
  const [movedCenter, setMovedCenter] = useState<[number, number] | null>(null);
  const [fromQuery, setFromQuery] = useState("");
  const [toQuery, setToQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterChip>("all");
  const [routeSuggestion, setRouteSuggestion] =
    useState<RouteSuggestionResult | null>(null);

  // Modals & drawers
  const [mobileSheetState, setMobileSheetState] =
    useState<MobileSheetState>("half");
  const [quickPostOpen, setQuickPostOpen] = useState(false);
  const [prefillPin, setPrefillPin] = useState<PinDTO | null>(null);
  const [pickMode, setPickMode] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<[number, number] | null>(
    null
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [inspectUsername, setInspectUsername] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [proBenefitsOpen, setProBenefitsOpen] = useState(false);
  const [proPhoneNumber, setProPhoneNumber] = useState("0900123456");
  const [proCheckoutBusy, setProCheckoutBusy] = useState(false);
  const [proCheckoutError, setProCheckoutError] = useState<string | null>(null);
  const [chapaCheckout, setChapaCheckout] =
    useState<SubscriptionCheckoutResponse | null>(null);
  const [chapaVerifying, setChapaVerifying] = useState(false);
  const [pendingProCheckoutAfterAuth, setPendingProCheckoutAfterAuth] =
    useState(false);
  const [pendingChatSharePin, setPendingChatSharePin] = useState<PinDTO | null>(
    null
  );

  // PWA & Web Push
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushPermission, setPushPermission] = useState<string>("default");

  // Social, commutes & notifications
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [followedUsers, setFollowedUsers] = useState<Set<string>>(new Set());
  const [followedRoutes, setFollowedRoutes] = useState<Set<string>>(new Set());
  const [commutes, setCommutes] = useState<SavedCommuteDTO[]>([]);
  const [tourOpen, setTourOpen] = useState(false);
  const [activeRouteGeometry, setActiveRouteGeometry] =
    useState<RouteGeometryResponse | null>(null);
  const [routeStops, setRouteStops] = useState<
    { label: string; lat: number; lng: number }[]
  >([]);
  const [nearestTerminalLabel, setNearestTerminalLabel] =
    useState<NearestTerminalLabel | null>(null);
  const modeDockRef = useRef<HTMLDivElement | null>(null);

  const scrollModeDock = (direction: -1 | 1) => {
    modeDockRef.current?.scrollBy({
      left: direction * 220,
      behavior: "smooth",
    });
  };

  const showToast = useCallback(
    (message: string, type: "info" | "success" | "error" = "info") => {
      if (type === "error") {
        toast.error(message);
      } else if (type === "success") {
        toast.success(message);
      } else {
        toast.info(message);
      }
    },
    []
  );

  // Apply theme & lang to document
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.lang = lang;
  }, [theme, lang]);

  const handleChangeLang = (nextLang: AppLang) => {
    setLang(nextLang);
    saveStoredLang(nextLang);
  };

  const handleChangeTheme = (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    saveStoredTheme(nextTheme);
  };

  const handleChangeEthCalendar = (enabled: boolean) => {
    setUseEthCalendar(enabled);
    saveStoredEthCalendar(enabled);
  };

  const loadPins = useCallback(
    async (
      targetLng: number,
      targetLat: number,
      fromVal: string,
      toVal: string,
      filterVal: FilterChip,
      citySlug: string,
      token?: string | null,
      panToMatch = false
    ) => {
      setLoadingPins(true);
      try {
        const res = await fetchNearbyPins(
          {
            lat: targetLat,
            lng: targetLng,
            radius: 10000,
            citySlug,
            from: fromVal,
            to: toVal,
            type: filterVal,
          },
          token
        );
        const nextPins = res.pins ?? [];
        setPins(nextPins);

        if (panToMatch && (fromVal.trim() || toVal.trim())) {
          const fromLow = fromVal.trim().toLowerCase();
          const toLow = toVal.trim().toLowerCase();
          const focusPin =
            (fromLow
              ? nextPins.find((p) =>
                  p.fromPlace.toLowerCase().includes(fromLow)
                )
              : undefined) ??
            (toLow
              ? nextPins.find((p) => p.toPlace.toLowerCase().includes(toLow))
              : undefined) ??
            nextPins[0];

          if (focusPin) {
            const coords = focusPin.location.coordinates;
            setCenter(coords);
            setMapZoom(14.5);
            setLastQueriedCenter(coords);
            setMovedCenter(null);
          } else if (fromLow) {
            const hub = activeCity.hubs.find(
              (h) =>
                h.name.toLowerCase().includes(fromLow) ||
                h.nameAm.includes(fromVal.trim())
            );
            if (hub) {
              const hubCoords: [number, number] = [hub.lng, hub.lat];
              setCenter(hubCoords);
              setMapZoom(14.2);
              setLastQueriedCenter(hubCoords);
              setMovedCenter(null);
            }
          }
        }

        if (fromVal.trim() && toVal.trim()) {
          fetchRouteSuggestions(fromVal, toVal, token, citySlug)
            .then((sug) => setRouteSuggestion(sug))
            .catch(() => setRouteSuggestion(null));
        } else {
          setRouteSuggestion(null);
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : getStrings(lang).errLoadPins,
          "error"
        );
      } finally {
        setLoadingPins(false);
      }
    },
    [showToast, lang, activeCity.hubs]
  );

  const snapToClosestTerminal = useCallback(
    async (
      gpsLat: number,
      gpsLng: number,
      targetCity: CityDTO,
      fromVal: string,
      toVal: string,
      filterVal: FilterChip,
      token?: string | null
    ) => {
      let terminalLng = gpsLng;
      let terminalLat = gpsLat;

      const haversineM = (aLat: number, aLng: number, bLat: number, bLng: number) => {
        const toRad = (d: number) => (d * Math.PI) / 180;
        const dLat = toRad(bLat - aLat);
        const dLng = toRad(bLng - aLng);
        const s =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
        return 6371000 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
      };

      let bestDist = Infinity;
      let bestLabel = targetCity.name;
      for (const hub of targetCity.hubs ?? []) {
        const d = haversineM(gpsLat, gpsLng, hub.lat, hub.lng);
        if (d < bestDist) {
          bestDist = d;
          terminalLng = hub.lng;
          terminalLat = hub.lat;
          bestLabel = hub.name;
        }
      }

      try {
        const nearbyRes = await fetchNearbyPins(
          {
            lat: gpsLat,
            lng: gpsLng,
            radius: 15000,
            citySlug: targetCity.slug,
            from: "",
            to: "",
            type: "all",
          },
          token
        );
        const nearbyPins = nearbyRes.pins ?? [];
        for (const p of nearbyPins) {
          const [pLng, pLat] = p.location.coordinates;
          const d = haversineM(gpsLat, gpsLng, pLat, pLng);
          if (d < bestDist) {
            bestDist = d;
            terminalLng = pLng;
            terminalLat = pLat;
            bestLabel = `${p.fromPlace} → ${p.toPlace}`;
          }
        }
      } catch {
        // Fallback to closest city hub
      }

      setCenter([terminalLng, terminalLat]);
      setMapZoom(16.0);
      setLastQueriedCenter([gpsLng, gpsLat]);
      setMovedCenter(null);
      if (Number.isFinite(bestDist)) {
        const distanceText =
          bestDist < 1000
            ? `${Math.round(bestDist)} m`
            : `${(bestDist / 1000).toFixed(1)} km`;
        setNearestTerminalLabel({
          name: bestLabel,
          distanceText,
          coords: [terminalLng, terminalLat],
        });
      }
      loadPins(
        gpsLng,
        gpsLat,
        fromVal,
        toVal,
        filterVal,
        targetCity.slug,
        token
      );
    },
    [loadPins]
  );

  // Hydrate stored preferences, register SW, capture PWA install, and run GPS-first onboarding
  useEffect(() => {
    const storedAuth = loadStoredAuth();
    setAuth(storedAuth);
    const initialLang = loadStoredLang();
    setLang(initialLang);
    setTheme(loadStoredTheme());
    setUseEthCalendar(loadStoredEthCalendar());

    const savedCitySlug = loadStoredCitySlug();
    const initialCity = savedCitySlug
      ? getCityBySlug(savedCitySlug) ?? ETHIOPIAN_CITIES[0]
      : ETHIOPIAN_CITIES[0];
    setActiveCity(initialCity);
    setCenter([initialCity.center.lng, initialCity.center.lat]);
    setMapZoom(initialCity.defaultZoom);
    setLastQueriedCenter([initialCity.center.lng, initialCity.center.lat]);

    if (typeof window !== "undefined") {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/sw.js").catch(() => undefined);
      }

      if (typeof Notification !== "undefined" && "PushManager" in window) {
        setPushSupported(true);
        setPushPermission(Notification.permission);
      }

      const handleBeforeInstall = (e: Event) => {
        e.preventDefault();
        setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
      };
      window.addEventListener("beforeinstallprompt", handleBeforeInstall);

      // Check deep-link ?pin=<id> and ?chapa_sim=<txRef> / ?tx_ref=<txRef>
      const params = new URLSearchParams(window.location.search);
      const chapaTxRef = params.get("chapa_sim") || params.get("tx_ref");

      // Onboarding on first visit (skip if returning from Chapa redirect)
      if (chapaTxRef) {
        window.localStorage.setItem(ONBOARDING_DONE_KEY, "true");
      } else if (window.localStorage.getItem(ONBOARDING_DONE_KEY) !== "true") {
        setOnboardingOpen(true);
      } else if (window.localStorage.getItem(TOUR_DONE_KEY) !== "true") {
        setTourOpen(true);
      }

      if (chapaTxRef) {
        verifyProSubscription(chapaTxRef, storedAuth?.deviceToken)
          .then((res) => {
            if (res.verified && res.user) {
              setAuth((curr) => {
                const token = curr?.deviceToken ?? storedAuth?.deviceToken;
                if (!token) return curr;
                const updated: StoredAuth = {
                  username: res.user.username,
                  displayName: res.user.displayName,
                  city: res.user.city,
                  preferredLang: res.user.preferredLang ?? curr?.preferredLang,
                  deviceToken: token,
                  trustScore: res.user.trustScore,
                  tier: res.user.tier,
                  plan: res.user.plan,
                  trialEndsAt: res.user.trialEndsAt,
                  proExpiresAt: res.user.proExpiresAt ?? null,
                  chatUnlocked: res.user.chatUnlocked,
                  points: res.user.points,
                };
                saveStoredAuth(updated);
                return updated;
              });
              showToast(getStrings(initialLang).chapaSuccessToast, "success");
            }
          })
          .catch(() => {
            showToast(getStrings(initialLang).chapaErrorToast, "error");
          })
          .finally(() => {
            const url = new URL(window.location.href);
            url.searchParams.delete("chapa_sim");
            url.searchParams.delete("tx_ref");
            window.history.replaceState(null, "", url.toString());
          });
      }

      const deepPinId = params.get("pin");
      if (deepPinId) {
        fetchPinById(deepPinId, storedAuth?.deviceToken)
          .then((res) => {
            if (res.pin) {
              setSelectedPin(res.pin);
              setPins((prev) =>
                prev.some((p) => p.id === res.pin.id) ? prev : [res.pin, ...prev]
              );
              setCenter(res.pin.location.coordinates);
              setLastQueriedCenter(res.pin.location.coordinates);
              if (res.pin.citySlug) {
                const c = getCityBySlug(res.pin.citySlug);
                if (c) {
                  setActiveCity(c);
                  setMapZoom(Math.max(c.defaultZoom, 14.5));
                } else {
                  setMapZoom((z) => Math.max(z, 14.5));
                }
              } else {
                setMapZoom((z) => Math.max(z, 14.5));
              }
            } else {
              showToast(getStrings(initialLang).errSpotExpired, "error");
            }
          })
          .catch(() => {
            showToast(getStrings(initialLang).errSpotExpired, "error");
          });
      }

      // GPS-First Onboarding (high accuracy first, low-accuracy Wi-Fi/IP fallback for desktop browsers)
      if (navigator.geolocation) {
        const onGpsSuccess = async (pos: GeolocationPosition) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const accuracy = pos.coords.accuracy;
          setGpsCoords([lat, lng]);

          let detected = findNearestCity(lat, lng);
          try {
            const cityRes = await fetchCities(lat, lng);
            if (cityRes.cities?.length) setCities(cityRes.cities);
            if (cityRes.nearestCity) detected = cityRes.nearestCity;
          } catch {
            // Use local fallback
          }

          setNearestCitySlug(detected.slug);

          if (!deepPinId && (!savedCitySlug || detected.slug === initialCity.slug)) {
            setActiveCity(detected);
            await snapToClosestTerminal(
              lat,
              lng,
              detected,
              "",
              "",
              "all",
              storedAuth?.deviceToken
            );
          }

          if (
            isInsideEthiopia(lat, lng) &&
            accuracy <= 250 &&
            !loadPinHereDismissed()
          ) {
            setShowPinHerePrompt(true);
          }
        };

        navigator.geolocation.getCurrentPosition(
          onGpsSuccess,
          () => {
            navigator.geolocation.getCurrentPosition(
              onGpsSuccess,
              () => {
                // GPS denied or unavailable; stay on initial city
              },
              { enableHighAccuracy: false, maximumAge: 60000, timeout: 10000 }
            );
          },
          { enableHighAccuracy: true, timeout: 8000 }
        );
      }

      return () => {
        window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reload pins on filter, city, or auth change
  useEffect(() => {
    loadPins(
      center[0],
      center[1],
      fromQuery,
      toQuery,
      activeFilter,
      activeCity.slug,
      auth?.deviceToken,
      true
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilter, activeCity.slug, auth?.deviceToken]);

  // Poll notifications when authenticated
  const refreshNotifications = useCallback(async () => {
    if (!auth?.deviceToken) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const res = await fetchNotifications(auth.deviceToken);
      setNotifications(res.notifications ?? []);
      setUnreadCount(res.unreadCount ?? 0);
    } catch {
      // Ignore silent background fetch errors
    }
  }, [auth?.deviceToken]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  // Hydrate followed users and routes when authenticated
  const refreshFollows = useCallback(async () => {
    if (!auth?.deviceToken) {
      setFollowedUsers(new Set());
      setFollowedRoutes(new Set());
      return;
    }
    try {
      const res = await fetchFollows(auth.deviceToken);
      const users = new Set<string>();
      const routes = new Set<string>();
      for (const item of res.follows ?? []) {
        if (item.targetType === "user") {
          users.add(item.targetValue.trim().toLowerCase());
        } else if (item.targetType === "route") {
          routes.add(item.targetValue);
        }
      }
      setFollowedUsers(users);
      setFollowedRoutes(routes);
    } catch {
      // Ignore silent background fetch errors
    }
  }, [auth?.deviceToken]);

  useEffect(() => {
    refreshFollows();
  }, [refreshFollows]);

  const refreshCommutes = useCallback(async () => {
    if (!auth?.username) {
      setCommutes([]);
      return;
    }
    try {
      const res = await fetchCommutes(auth.username);
      setCommutes(res.commutes ?? []);
    } catch {
      // Ignore silent background fetch errors
    }
  }, [auth?.username]);

  useEffect(() => {
    refreshCommutes();
  }, [refreshCommutes]);

  const visiblePins = useMemo(() => {
    if (activeFilter === "all") {
      return pins;
    }
    if (activeFilter === "live_alert") {
      return pins.filter((p) => p.kind === "live_alert");
    }
    return pins.filter((p) => p.transportType === activeFilter);
  }, [pins, activeFilter]);

  const showSearchThisArea = useMemo(() => {
    if (pickMode || loadingPins || !movedCenter) return false;
    return computeDistanceMeters(movedCenter, lastQueriedCenter) > 300;
  }, [pickMode, loadingPins, movedCenter, lastQueriedCenter]);

  const handleSelectCity = (city: CityDTO) => {
    setActiveCity(city);
    saveStoredCitySlug(city.slug);
    const nextCenter: [number, number] = [city.center.lng, city.center.lat];
    setCenter(nextCenter);
    setMapZoom(city.defaultZoom);
    setLastQueriedCenter(nextCenter);
    setMovedCenter(null);
    setSelectedPin(null);
    setFromQuery("");
    setToQuery("");
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedPin(null);
    setLastQueriedCenter(center);
    setMovedCenter(null);
    loadPins(
      center[0],
      center[1],
      fromQuery,
      toQuery,
      activeFilter,
      activeCity.slug,
      auth?.deviceToken,
      true
    );
  };

  const handleClearCorridor = () => {
    setFromQuery("");
    setToQuery("");
    setSelectedPin(null);
    setLastQueriedCenter(center);
    setMovedCenter(null);
    loadPins(
      center[0],
      center[1],
      "",
      "",
      activeFilter,
      activeCity.slug,
      auth?.deviceToken
    );
  };

  const handleSelectHub = (hub: CityDTO["hubs"][number]) => {
    const nextCenter: [number, number] = [hub.lng, hub.lat];
    setCenter(nextCenter);
    setMapZoom(13.5);
    setLastQueriedCenter(nextCenter);
    setMovedCenter(null);
    setSelectedPin(null);
    loadPins(
      hub.lng,
      hub.lat,
      fromQuery,
      toQuery,
      activeFilter,
      activeCity.slug,
      auth?.deviceToken
    );
  };

  const handleSearchThisArea = () => {
    if (!movedCenter) return;
    const nextCenter = movedCenter;
    setCenter(nextCenter);
    setLastQueriedCenter(nextCenter);
    setMovedCenter(null);
    setSelectedPin(null);
    loadPins(
      nextCenter[0],
      nextCenter[1],
      fromQuery,
      toQuery,
      activeFilter,
      activeCity.slug,
      auth?.deviceToken
    );
  };

  const handleSwapCorridor = () => {
    const nextFrom = toQuery;
    const nextTo = fromQuery;
    setFromQuery(nextFrom);
    setToQuery(nextTo);
    loadPins(
      center[0],
      center[1],
      nextFrom,
      nextTo,
      activeFilter,
      activeCity.slug,
      auth?.deviceToken
    );
  };

  const handleNearMe = () => {
    if (!navigator.geolocation) {
      showToast(t.gpsUnavailable, "error");
      return;
    }
    const onSuccess = (pos: GeolocationPosition) => {
      const nextLng = pos.coords.longitude;
      const nextLat = pos.coords.latitude;
      setGpsCoords([nextLat, nextLng]);
      const nearest = findNearestCity(nextLat, nextLng);
      setNearestCitySlug(nearest.slug);
      setActiveCity(nearest);
      saveStoredCitySlug(nearest.slug);

      setSelectedPin(null);
      void snapToClosestTerminal(
        nextLat,
        nextLng,
        nearest,
        fromQuery,
        toQuery,
        activeFilter,
        auth?.deviceToken
      );
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      () => {
        navigator.geolocation.getCurrentPosition(
          onSuccess,
          () => {
            showToast(t.gpsDenied, "error");
          },
          { enableHighAccuracy: false, maximumAge: 60000, timeout: 10000 }
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const showRouteForLegs = useCallback(
    async (legs: PinDTO[]) => {
      if (legs.length === 0) {
        setActiveRouteGeometry(null);
        setRouteStops([]);
        return;
      }

      const stops: { label: string; lat: number; lng: number }[] = legs.map(
        (leg) => ({
          label: `${leg.fromPlace} → ${leg.toPlace}`,
          lat: leg.location.coordinates[1],
          lng: leg.location.coordinates[0],
        })
      );

      const lastLeg = legs[legs.length - 1];
      const destQuery = lastLeg.toPlace.trim();
      const destLower = destQuery.toLowerCase();
      const hubMatch = activeCity.hubs.find(
        (h) =>
          h.name.toLowerCase() === destLower ||
          h.nameAm.toLowerCase() === destLower ||
          h.name.toLowerCase().includes(destLower) ||
          destLower.includes(h.name.toLowerCase())
      );

      let destCoords: [number, number] | null = hubMatch
        ? [hubMatch.lat, hubMatch.lng]
        : null;

      if (!destCoords && destQuery) {
        try {
          const geoRes = await fetch(
            `/api/geocode?q=${encodeURIComponent(destQuery)}&city=${encodeURIComponent(activeCity.name)}`
          );
          if (geoRes.ok) {
            const geo = (await geoRes.json()) as {
              results?: { lat: number; lng: number }[];
            };
            if (geo.results && geo.results.length > 0) {
              destCoords = [geo.results[0].lat, geo.results[0].lng];
            }
          }
        } catch {
          // Non-fatal: keep leg-to-leg waypoints if >1 leg
        }
      }

      if (destCoords) {
        stops.push({
          label: lastLeg.toPlace,
          lat: destCoords[0],
          lng: destCoords[1],
        });
      }

      if (stops.length < 2) {
        setActiveRouteGeometry(null);
        setRouteStops([]);
        return;
      }

      try {
        const geom = await fetchRouteGeometry(
          stops.map((s) => [s.lat, s.lng] as [number, number])
        );
        setRouteStops(stops);
        setActiveRouteGeometry(geom);
      } catch {
        // Non-fatal
      }
    },
    [activeCity]
  );

  const handleSelectPin = (pin: PinDTO | null) => {
    setSelectedPin(pin);
    if (pin) {
      setCenter(pin.location.coordinates);
      setMovedCenter(null);
      void showRouteForLegs([pin]);
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("pin", pin.id);
        window.history.replaceState(null, "", url.toString());
      }
    } else if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("pin")) {
        url.searchParams.delete("pin");
        window.history.replaceState(null, "", url.toString());
      }
    }
  };

  const handleReact = async (
    pinId: string,
    type: ReactionType,
    options?: { queueStatus?: QueueStatus; fareVerdict?: FareVerdict }
  ) => {
    if (!auth?.deviceToken) {
      setAuthModalOpen(true);
      showToast(t.signInToConfirm);
      return;
    }

    const prevPins = pins;
    const prevSelected = selectedPin;

    const applyOptimistic = (p: PinDTO): PinDTO => {
      if (p.id !== pinId) return p;
      const was = p.myReaction;
      let likes = p.likesCount;
      let dislikes = p.dislikesCount;
      if (was === "like" || was === "still_here") likes = Math.max(0, likes - 1);
      if (was === "dislike") dislikes = Math.max(0, dislikes - 1);
      if (type === "like" || type === "still_here") likes += 1;
      if (type === "dislike") dislikes += 1;
      return {
        ...p,
        likesCount: likes,
        dislikesCount: dislikes,
        myReaction: type,
        queueStatus: options?.queueStatus ?? p.queueStatus,
        queueUpdatedAt: options?.queueStatus
          ? new Date().toISOString()
          : p.queueUpdatedAt,
        fairCount:
          options?.fareVerdict === "fair"
            ? (p.fairCount ?? 0) + 1
            : p.fairCount,
        overpricedCount:
          options?.fareVerdict === "overpriced"
            ? (p.overpricedCount ?? 0) + 1
            : p.overpricedCount,
        lastConfirmedAt:
          type === "still_here" ? new Date().toISOString() : p.lastConfirmedAt,
      };
    };

    setPins((curr) => curr.map(applyOptimistic));
    if (selectedPin?.id === pinId) {
      setSelectedPin(applyOptimistic(selectedPin));
    }

    try {
      const res = await reactToPin(pinId, type, auth.deviceToken, options);
      setPins((curr) => curr.map((p) => (p.id === pinId ? res.pin : p)));
      if (selectedPin?.id === pinId) {
        setSelectedPin(res.pin);
      }
      if (type === "still_here") {
        showToast(t.confirmedActive, "success");
      }
    } catch (err) {
      setPins(prevPins);
      setSelectedPin(prevSelected);
      showToast(
        err instanceof Error ? err.message : t.errReactFailed,
        "error"
      );
    }
  };

  const handleApplyCommute = (fromPlace: string, toPlace: string) => {
    setFromQuery(fromPlace);
    setToQuery(toPlace);
    setSelectedPin(null);
    loadPins(
      center[0],
      center[1],
      fromPlace,
      toPlace,
      activeFilter,
      activeCity.slug,
      auth?.deviceToken
    );
  };

  const handleSaveCommute = async (
    label: string,
    fromPlace: string,
    toPlace: string
  ) => {
    if (!auth?.deviceToken) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await saveCommute(
        {
          username: auth.username,
          deviceToken: auth.deviceToken,
          label,
          fromPlace,
          toPlace,
          city: activeCity.slug,
        },
        auth.deviceToken
      );
      setCommutes((curr) => [res.commute, ...curr]);
      showToast(`${label}: ${fromPlace} → ${toPlace}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not save commute",
        "error"
      );
    }
  };

  const handleDeleteCommute = async (id: string) => {
    if (!auth?.deviceToken) return;
    const prev = commutes;
    setCommutes((curr) => curr.filter((c) => c.id !== id));
    try {
      await deleteCommute(id, auth.username, auth.deviceToken);
    } catch {
      setCommutes(prev);
    }
  };

  const handleToggleFollowUser = async (targetUsername: string) => {
    if (!auth?.deviceToken) {
      setAuthModalOpen(true);
      return;
    }
    const normalizedUser = targetUsername.trim().toLowerCase();
    const isFollowing = followedUsers.has(normalizedUser);
    const next = new Set(followedUsers);
    if (isFollowing) next.delete(normalizedUser);
    else next.add(normalizedUser);
    setFollowedUsers(next);

    try {
      if (isFollowing) {
        await unfollowTarget("user", normalizedUser, auth.deviceToken);
        showToast(`Unfollowed @${targetUsername}`);
      } else {
        await followTarget("user", normalizedUser, auth.deviceToken);
        showToast(`Following @${targetUsername}`);
      }
    } catch (err) {
      setFollowedUsers(followedUsers);
      showToast(
        err instanceof Error ? err.message : t.errFollowFailed,
        "error"
      );
    }
  };

  const handleToggleFollowRoute = async (
    fromPlace: string,
    toPlace: string
  ) => {
    if (!auth?.deviceToken) {
      setAuthModalOpen(true);
      return;
    }
    const key = toRouteFollowKey(fromPlace, toPlace);
    const isFollowing = followedRoutes.has(key);
    const next = new Set(followedRoutes);
    if (isFollowing) next.delete(key);
    else next.add(key);
    setFollowedRoutes(next);

    try {
      if (isFollowing) {
        await unfollowTarget("route", key, auth.deviceToken);
        showToast(`Unfollowed ${fromPlace} - ${toPlace}`);
      } else {
        await followTarget("route", key, auth.deviceToken);
        showToast(`Following ${fromPlace} - ${toPlace}`);
      }
    } catch (err) {
      setFollowedRoutes(followedRoutes);
      showToast(
        err instanceof Error ? err.message : t.errFollowFailed,
        "error"
      );
    }
  };

  const handleOpenQuickPost = (pinToPrefill?: PinDTO) => {
    if (!auth?.deviceToken) {
      setAuthModalOpen(true);
      showToast(t.signInToPin);
      return;
    }
    setPrefillPin(pinToPrefill ?? null);
    setQuickPostOpen(true);
  };

  const handleCreatePin = async (
    payloadOrList: CreatePinPayload | CreatePinPayload[]
  ) => {
    if (!auth?.deviceToken) {
      setAuthModalOpen(true);
      throw new Error(t.signInToPin);
    }
    const list = Array.isArray(payloadOrList)
      ? payloadOrList
      : [payloadOrList];
    const createdPins: PinDTO[] = [];
    for (const payload of list) {
      const res = await createPin(payload, auth.deviceToken);
      createdPins.push(res.pin);
    }
    setPins((curr) => [...createdPins, ...curr]);
    if (createdPins.length > 0) {
      setSelectedPin(createdPins[0]);
      setCenter(createdPins[0].location.coordinates);
      void showRouteForLegs(createdPins);
    }
    setPickedCoords(null);
    setShowPinHerePrompt(false);
    savePinHereDismissed();
    showToast(
      list[0]?.kind === "live_alert" ? t.alertPublished : t.spotPublished
    );
  };

  const handleMarkAllRead = async () => {
    if (!auth?.deviceToken) return;
    try {
      await markNotificationsRead(auth.deviceToken);
      setNotifications((curr) => curr.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      showToast(t.errMarkRead, "error");
    }
  };

  const markOneNotificationRead = (notifId: string) => {
    const target = notifications.find((n) => n.id === notifId);
    if (!target || target.read) return;
    setNotifications((curr) =>
      curr.map((n) => (n.id === notifId ? { ...n, read: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
    if (auth?.deviceToken) {
      markNotificationsRead(auth.deviceToken, [notifId]).catch(() => {});
    }
  };

  const handleSelectNotification = async (notif: NotificationDTO) => {
    markOneNotificationRead(notif.id);
    setNotifOpen(false);
    const match = pins.find((p) => p.id === notif.pinId);
    if (match) {
      handleSelectPin(match);
      return;
    }
    try {
      const res = await fetchPinById(notif.pinId, auth?.deviceToken);
      if (res.pin) {
        setPins((curr) =>
          curr.some((p) => p.id === res.pin.id) ? curr : [res.pin, ...curr]
        );
        handleSelectPin(res.pin);
      }
    } catch {
      showToast(t.errSpotExpired, "error");
    }
  };

  const handleEnablePush = async () => {
    if (
      typeof Notification === "undefined" ||
      !("PushManager" in window) ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setPushPermission(permission);
      if (permission !== "granted") return;

      if (!auth?.deviceToken) return;
      const vapid = await fetchVapidPublicKey();
      if (!vapid.publicKey) {
        showToast(t.alertsEnabled, "success");
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(
            vapid.publicKey
          ) as unknown as BufferSource,
        }));

      const json = sub.toJSON();
      if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
        await subscribePush(
          {
            endpoint: json.endpoint,
            keys: {
              p256dh: json.keys.p256dh,
              auth: json.keys.auth,
            },
          },
          auth.deviceToken
        );
      }
      showToast(t.alertsEnabled, "success");
    } catch {
      showToast(t.alertsBlocked, "error");
    }
  };

  const handleInstallPwa = async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredInstallPrompt(null);
    }
  };

  const handleDownloadApk = async () => {
    showToast(t.apkChecking);
    try {
      const info = await fetchLatestApk();
      if (!info.available) {
        showToast(t.apkNotReady, "error");
        return;
      }
      showToast(t.apkDownloading(info.version));
      if (typeof window !== "undefined") {
        window.location.href = info.downloadUrl || "/api/app/apk";
      }
    } catch {
      showToast(t.apkNotReady, "error");
    }
  };

  const handleCloseOnboarding = () => {
    setOnboardingOpen(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ONBOARDING_DONE_KEY, "true");
      if (window.localStorage.getItem(TOUR_DONE_KEY) !== "true") {
        setTourOpen(true);
      }
    }
  };

  const handleCloseTour = () => {
    setTourOpen(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(TOUR_DONE_KEY, "true");
    }
  };

  const handleStartProCheckoutWithToken = async (
    deviceToken: string,
    phoneNumber?: string
  ) => {
    setProCheckoutBusy(true);
    setProCheckoutError(null);
    try {
      const trimmedPhone = phoneNumber?.trim();
      if (trimmedPhone && !/^0[79]\d{8}$/.test(trimmedPhone)) {
        setProCheckoutError(
          lang === "am"
            ? "እባክዎ ትክክለኛ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (09xxxxxxxx)"
            : "Enter a valid 10-digit Ethiopian number (09xxxxxxxx)"
        );
        return;
      }
      const res = await startProCheckout(
        deviceToken,
        trimmedPhone || undefined
      );
      setProBenefitsOpen(false);
      if (res.mode === "chapa_testnet" && res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
        return;
      }
      setChapaCheckout(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.chapaErrorToast;
      setProCheckoutError(msg);
      showToast(msg, "error");
    } finally {
      setProCheckoutBusy(false);
    }
  };

  const handleStartProCheckout = async () => {
    if (!auth?.deviceToken) {
      setPendingProCheckoutAfterAuth(true);
      setAuthModalOpen(true);
      showToast(t.signInToConfirm);
      return;
    }
    setProCheckoutError(null);
    setProBenefitsOpen(true);
  };

  const handleVerifyChapaPayment = async () => {
    if (!chapaCheckout) return;
    setChapaVerifying(true);
    try {
      const res = await verifyProSubscription(
        chapaCheckout.txRef,
        auth?.deviceToken
      );
      if (res.verified && res.user && auth?.deviceToken) {
        const updated: StoredAuth = {
          ...auth,
          trustScore: res.user.trustScore,
          tier: res.user.tier,
          plan: res.user.plan,
          trialEndsAt: res.user.trialEndsAt,
          proExpiresAt: res.user.proExpiresAt ?? null,
          chatUnlocked: res.user.chatUnlocked,
          points: res.user.points,
        };
        saveStoredAuth(updated);
        setAuth(updated);
        setChapaCheckout(null);
        showToast(t.chapaSuccessToast, "success");
      } else {
        showToast(t.chapaErrorToast, "error");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t.chapaErrorToast,
        "error"
      );
    } finally {
      setChapaVerifying(false);
    }
  };

  const handleJumpToPinFromChat = async (
    pinId: string,
    lat?: number,
    lng?: number
  ) => {
    if (pinId) {
      const existing = pins.find((p) => p.id === pinId);
      if (existing) {
        handleSelectPin(existing);
        return;
      }
      try {
        const res = await fetchPinById(pinId, auth?.deviceToken);
        if (res.pin) {
          setPins((curr) =>
            curr.some((p) => p.id === res.pin.id) ? curr : [res.pin, ...curr]
          );
          handleSelectPin(res.pin);
          return;
        }
      } catch {
        showToast(t.errSpotExpired, "error");
      }
    }
    if (typeof lat === "number" && typeof lng === "number") {
      setSelectedPin(null);
      setCenter([lng, lat]);
      setMapZoom((z) => Math.max(z, 15));
      setLastQueriedCenter([lng, lat]);
      setMovedCenter(null);
    }
  };

  const cityDisplay = lang === "am" ? activeCity.nameAm : activeCity.name;

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[var(--bg-canvas)]">
      {/* Full-bleed MapLibre GL canvas */}
      <TransitMap
        pins={visiblePins}
        selectedPinId={selectedPin?.id ?? null}
        center={center}
        zoom={mapZoom}
        lang={lang}
        theme={theme}
        mobileSheetState={mobileSheetState}
        pickMode={pickMode}
        pickedCoords={pickedCoords}
        onSelectPin={handleSelectPin}
        onMapPick={(lat, lng) => {
          setPickedCoords([lat, lng]);
          setPickMode(false);
          handleOpenQuickPost();
        }}
        onCancelPick={() => {
          setPickMode(false);
          setPickedCoords(null);
        }}
        onCenterChange={(lat, lng) => setMovedCenter([lng, lat])}
        activeRouteGeometry={activeRouteGeometry}
        routeStops={routeStops}
        onClearRoute={() => {
          setActiveRouteGeometry(null);
          setRouteStops([]);
        }}
        nearestTerminalLabel={nearestTerminalLabel}
        onDismissNearestTerminal={() => setNearestTerminalLabel(null)}
      />

      {/* Top Navbar: Brand + From/To Search Bar + Download APK, Notification Bell, Profile */}
      <header className="fixed inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-glass)] px-3 py-2 backdrop-blur-md md:flex-nowrap md:px-4">
        {/* Left: Brand + Search Capsule */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="hidden shrink-0 items-center gap-2 md:flex">
            <img
              src="/icon.png"
              alt="GuzoPin"
              className="h-7 w-7 rounded-lg object-cover shadow-sm"
            />
            <span className="text-sm font-extrabold tracking-tight text-[var(--text-primary)]">
              GuzoPin
            </span>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="flex min-w-0 flex-1 items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1 md:max-w-[560px]"
          >
            {/* 21-City Switcher */}
            <button
              type="button"
              onClick={() => setCityPickerOpen(true)}
              aria-label={t.selectCity}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <span className="max-w-[78px] truncate">{cityDisplay}</span>
              <ChevronDown className="h-3 w-3 text-[var(--text-muted)]" />
            </button>

            <PlaceAutocompleteInput
              value={fromQuery}
              onChange={setFromQuery}
              activeCity={activeCity}
              lang={lang}
              placeholder={t.fromPlaceholder}
              ariaLabel={t.fromLabel}
              className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-sm"
            />
            <button
              type="button"
              onClick={handleSwapCorridor}
              aria-label={t.swapRoute}
              className="shrink-0 rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            <PlaceAutocompleteInput
              value={toQuery}
              onChange={setToQuery}
              activeCity={activeCity}
              lang={lang}
              placeholder={t.toPlaceholder}
              ariaLabel={t.toLabel}
              className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-sm"
            />
            {(fromQuery.trim() || toQuery.trim()) && (
              <button
                type="button"
                onClick={handleClearCorridor}
                title={t.clearCorridor}
                aria-label={t.clearCorridor}
                className="shrink-0 rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="submit"
              aria-label={t.searchRoute}
              className="shrink-0 rounded-lg border border-[var(--border-active)] bg-[var(--bg-active)] p-1.5 text-[var(--text-on-active)] hover:opacity-90"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNearMe}
              title={
                lang === "am"
                  ? "በአቅራቢያዎ ያለውን ተርሚናል ያግኙ"
                  : "Find nearest terminal to you"
              }
              aria-label={
                lang === "am"
                  ? "በአቅራቢያዎ ያለውን ተርሚናል ያግኙ"
                  : "Find nearest terminal to you"
              }
              className="group relative shrink-0 rounded-xl border border-[var(--minibus-cobalt)]/35 bg-[var(--bg-surface)] p-2 text-[var(--minibus-cobalt)] shadow-sm transition-colors hover:bg-[var(--minibus-cobalt)] hover:text-white"
            >
              <LocateFixed className="h-5 w-5" />
              <span className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] shadow-lg group-hover:block">
                {lang === "am"
                  ? "በአቅራቢያዎ ያለውን ተርሚናል ያግኙ"
                  : "Find nearest terminal to you"}
              </span>
            </button>
          </form>
        </div>

        {/* Right: City Chat, Download APK, Notification Bell, Profile */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            aria-label={t.cityChatTitle(cityDisplay)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] md:px-3.5 md:text-sm"
          >
            <MessageSquare className="h-4 w-4 text-[#3B82F6]" />
            <span className="hidden sm:inline">
              {lang === "am" ? "ውይይት" : "Chat"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownloadApk}
            className="hidden items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] lg:inline-flex md:text-sm"
          >
            <Download className="h-4 w-4 text-[var(--anbessa-amber)]" />
            <span>{t.androidApk}</span>
          </button>

          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label={t.updatesTitle}
            className="relative inline-flex items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2 text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Bell className="h-4 w-4 md:h-[18px] md:w-[18px]" />
            {unreadCount > 0 && (
              <span className="tabular-nums absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--signal-crimson)] px-1 text-[10px] font-bold leading-none text-white">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setAiOpen(true)}
            title="AI Navigator"
            aria-label="AI Navigator"
            className="gp-ai-trigger"
          >
            <span
              style={{
                background:
                  "linear-gradient(135deg, var(--enamel-pine), var(--enamel-glaze))",
              }}
              className="flex h-5 w-5 items-center justify-center rounded-md"
            >
              <Sparkles className="h-3 w-3 text-white" />
            </span>
            <span className="hidden sm:inline tracking-tight">AI Guide</span>
          </button>

          <button
            type="button"
            onClick={() => setTourOpen(true)}
            title={lang === "am" ? "የባህሪያት መመሪያ" : "Feature guide"}
            aria-label={lang === "am" ? "የባህሪያት መመሪያ" : "Feature guide"}
            className="inline-flex items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[#3B82F6]"
          >
            <HelpCircle className="h-4 w-4 md:h-[18px] md:w-[18px]" />
          </button>

          <div className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] p-0.5 text-xs font-semibold text-[var(--text-primary)] md:text-sm">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              aria-label={auth ? `@${auth.username}` : t.signIn}
              className="inline-flex items-center gap-2 rounded-full py-0.5 pl-0.5 pr-2.5 transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--minibus-cobalt)] text-xs font-bold text-white">
                {auth ? (
                  (auth.username.charAt(0) || "U").toUpperCase()
                ) : (
                  <User className="h-3.5 w-3.5" />
                )}
              </span>
              <span className="hidden max-w-[110px] truncate sm:inline">
                {auth ? `@${auth.username}` : t.signIn}
              </span>
            </button>
            <span
              aria-hidden="true"
              className="mx-0.5 h-4 w-px bg-[var(--border-hairline)]"
            />
            <button
              type="button"
              onClick={() =>
                handleChangeTheme(theme === "dark" ? "light" : "dark")
              }
              title={theme === "dark" ? t.themeLight : t.themeDark}
              aria-label={theme === "dark" ? t.themeLight : t.themeDark}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--anbessa-amber)]"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5 text-[#FBBF24]" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Transport mode bar + Dynamic Hub chips below top navbar */}
      <div className="pointer-events-none fixed inset-x-0 top-[62px] z-20 px-2.5 md:px-4">
        <div className="pointer-events-auto flex w-full flex-col gap-1.5 md:max-w-[660px] lg:max-w-[760px]">

          {/* Unified transport mode selector bar (matches search capsule & sidebar) */}
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-glass)] p-1 backdrop-blur-md md:p-1.5">
            <button
              type="button"
              aria-label="Scroll transport modes left"
              onClick={() => scrollModeDock(-1)}
              className="hidden h-12 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)] sm:inline-flex md:h-14 md:w-7"
            >
              <ChevronLeft className="h-4 w-4 md:h-5 md:w-5" />
            </button>

            <div
              ref={modeDockRef}
              className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto md:gap-1.5"
            >
              {FILTER_IDS.map((fid) => {
                const active = activeFilter === fid;
                return (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => setActiveFilter(fid)}
                    className={`flex h-[54px] shrink-0 flex-col items-center justify-center rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition-all md:h-[64px] md:px-2.5 md:text-[11.5px] ${
                      fid === "all"
                        ? "min-w-[52px] md:min-w-[60px]"
                        : "min-w-[66px] md:min-w-[78px]"
                    } ${
                      active
                        ? "border-[var(--minibus-cobalt)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-[0_0_0_1px_var(--minibus-cobalt)]"
                        : "border-transparent bg-transparent text-[var(--text-secondary)] hover:border-[var(--border-hairline)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {fid === "all" ? (
                      <span className="mb-0.5 flex h-7 w-7 items-center justify-center rounded-md bg-[var(--bg-subtle)] text-[var(--minibus-cobalt)] md:h-8 md:w-8">
                        <LayoutGrid className="h-4 w-4 md:h-[18px] md:w-[18px]" />
                      </span>
                    ) : fid === "live_alert" ? (
                      <span className="mb-0.5 flex h-7 w-10 items-center justify-center md:h-8 md:w-12">
                        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-[#F59E0B] to-[#DC2626] text-white shadow-sm md:h-7 md:w-7">
                          <AlertTriangle className="h-3.5 w-3.5 md:h-4 md:w-4" />
                        </span>
                      </span>
                    ) : (
                      <img
                        src={`/icons/transport/${fid}.png`}
                        alt=""
                        className="mb-0.5 h-7 w-10 rounded-md object-contain md:h-8 md:w-12"
                      />
                    )}
                    <span className="max-w-[68px] truncate leading-tight md:max-w-[78px]">
                      {t.filters[fid]}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-label="Scroll transport modes right"
              onClick={() => scrollModeDock(1)}
              className="hidden h-12 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)] sm:inline-flex md:h-14 md:w-7"
            >
              <ChevronRight className="h-4 w-4 md:h-5 md:w-5" />
            </button>
          </div>

          {/* Dynamic 1-tap city hub chips */}
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
            {activeCity.hubs.map((hub) => {
              const isNearHub =
                Math.abs(center[0] - hub.lng) < 0.002 &&
                Math.abs(center[1] - hub.lat) < 0.002;
              const hubLabel = lang === "am" ? hub.nameAm : hub.name;
              return (
                <button
                  key={hub.name}
                  type="button"
                  onClick={() => handleSelectHub(hub)}
                  className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold backdrop-blur-md transition-colors ${
                    isNearHub
                      ? "border-[var(--anbessa-amber)] bg-[var(--anbessa-amber)]/15 text-[var(--anbessa-amber)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-glass)] text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {hubLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Responsive Left Panel / Bottom Sheet */}
      <PinDetailSheet
        pins={visiblePins}
        loading={loadingPins}
        selectedPin={selectedPin}
        routeSuggestion={routeSuggestion}
        activeCity={activeCity}
        lang={lang}
        useEthCalendar={useEthCalendar}
        currentUsername={auth?.username ?? null}
        followedUsers={followedUsers}
        followedRoutes={followedRoutes}
        commutes={commutes}
        activeFromQuery={fromQuery}
        activeToQuery={toQuery}
        mobileState={mobileSheetState}
        onMobileStateChange={setMobileSheetState}
        onSelectPin={handleSelectPin}
        onReact={handleReact}
        onToggleFollowUser={handleToggleFollowUser}
        onToggleFollowRoute={handleToggleFollowRoute}
        onApplyCommute={handleApplyCommute}
        onSaveCommute={handleSaveCommute}
        onDeleteCommute={handleDeleteCommute}
        onOpenQuickPost={handleOpenQuickPost}
        onInspectUser={(username) => setInspectUsername(username)}
        onShareInChat={(pin) => {
          setPendingChatSharePin(pin);
          setChatOpen(true);
        }}
        onShowRouteOnMap={(legs) => {
          void showRouteForLegs(legs);
        }}
        onUpdatePin={async (pinId, payload) => {
          if (!auth?.deviceToken) {
            setAuthModalOpen(true);
            return;
          }
          try {
            const res = await updatePin(pinId, payload, auth.deviceToken);
            setPins((prev) =>
              prev.map((p) => (p.id === pinId ? res.pin : p))
            );
            setSelectedPin(res.pin);
            showToast(lang === "am" ? "ፒኑ ተሻሽሏል" : "Pin updated", "success");
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : "Failed to update pin",
              "error"
            );
          }
        }}
        onDeletePin={async (pinId) => {
          if (!auth?.deviceToken) {
            setAuthModalOpen(true);
            return;
          }
          try {
            await deletePin(pinId, auth.deviceToken);
            setPins((prev) => prev.filter((p) => p.id !== pinId));
            setSelectedPin(null);
            showToast(lang === "am" ? "ፒኑ ተሰርዟል" : "Pin deleted");
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : "Failed to delete pin",
              "error"
            );
          }
        }}
        onRequestUpdate={async (pinId, note) => {
          if (!auth?.deviceToken) {
            setAuthModalOpen(true);
            return;
          }
          try {
            await requestPinUpdateNote(pinId, note, auth.deviceToken);
            showToast(
              lang === "am"
                ? "የማሻሻያ ጥያቄ ለባለቤቱ ተልኳል"
                : "Update request sent to pin author"
            );
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : "Failed to send request",
              "error"
            );
          }
        }}
        onNotify={(msg) => showToast(msg)}
      />

      {/* Search this area pill when map is panned > 300m */}
      {showSearchThisArea && (
        <button
          type="button"
          onClick={handleSearchThisArea}
          className="fixed left-1/2 top-[154px] z-30 -translate-x-1/2 rounded-full border border-[var(--border-active)] bg-[var(--bg-active)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-on-active)] hover:opacity-90 md:left-[calc(50%+190px)] md:top-[158px]"
        >
          {t.searchThisArea}
        </button>
      )}

      {/* GPS-First Dismissible "Want to pin a taxi spot right here?" Card */}
      {showPinHerePrompt && gpsCoords && !quickPostOpen && (
        <div
          role="region"
          aria-label={t.pinHereQuestion}
          className={`fixed left-3 right-3 z-30 mx-auto flex max-w-md items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-2.5 shadow-lg transition-[bottom] duration-200 md:bottom-6 md:left-[404px] md:right-auto ${
            mobileSheetState === "collapsed"
              ? "bottom-[132px]"
              : mobileSheetState === "half"
                ? "bottom-[calc(48dvh+68px)]"
                : "hidden md:flex"
          }`}
        >
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            {t.pinHereQuestion}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShowPinHerePrompt(false);
                savePinHereDismissed();
                setPickedCoords(gpsCoords);
                handleOpenQuickPost();
              }}
              className="rounded-lg bg-[var(--minibus-cobalt)] px-3 py-1 text-xs font-semibold text-white hover:opacity-90"
            >
              {t.pinHereYes}
            </button>
            <button
              type="button"
              aria-label={t.pinHereDismiss}
              onClick={() => {
                setShowPinHerePrompt(false);
                savePinHereDismissed();
              }}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Single thumb-zone + Pin Spot button (follows retractable sheet on mobile) */}
      {!pickMode && (
        <button
          type="button"
          onClick={() => handleOpenQuickPost()}
          className={`fixed right-3 z-30 items-center gap-1.5 rounded-xl border border-[var(--minibus-cobalt)] bg-[var(--minibus-cobalt)] px-3.5 py-2.5 text-sm font-semibold text-white shadow-lg transition-[bottom] duration-200 hover:opacity-90 md:bottom-6 md:right-6 md:inline-flex md:px-5 md:py-3.5 md:text-base ${
            mobileSheetState === "collapsed"
              ? "bottom-[76px] inline-flex"
              : mobileSheetState === "half"
                ? "bottom-[calc(48dvh+12px)] inline-flex"
                : "hidden md:inline-flex"
          }`}
        >
          <Plus className="h-4 w-4" />
          <span>{t.pinSpot}</span>
        </button>
      )}

      {/* Modals & Drawers */}
      <QuickPostModal
        open={quickPostOpen}
        initialCoords={pickedCoords ?? gpsCoords ?? [center[1], center[0]]}
        activeCity={activeCity}
        lang={lang}
        prefillPin={prefillPin}
        onClose={() => {
          setQuickPostOpen(false);
          setPrefillPin(null);
          setPickedCoords(null);
        }}
        onRequestMapPick={() => {
          setQuickPostOpen(false);
          setPickMode(true);
        }}
        onSubmit={handleCreatePin}
      />

      <AuthAndProfileModal
        open={authModalOpen || Boolean(inspectUsername)}
        auth={auth}
        activeCity={activeCity}
        gpsCoords={gpsCoords}
        lang={lang}
        theme={theme}
        useEthCalendar={useEthCalendar}
        pushSupported={pushSupported}
        pushPermission={pushPermission}
        canInstallPwa={Boolean(deferredInstallPrompt)}
        inspectUsername={inspectUsername}
        currentUsername={auth?.username ?? null}
        isFollowingInspected={
          inspectUsername
            ? followedUsers.has(inspectUsername.trim().toLowerCase())
            : false
        }
        onChangeLang={handleChangeLang}
        onChangeTheme={handleChangeTheme}
        onChangeEthCalendar={handleChangeEthCalendar}
        onEnablePush={handleEnablePush}
        onInstallPwa={handleInstallPwa}
        onDownloadApk={handleDownloadApk}
        onOpenChat={() => {
          setAuthModalOpen(false);
          setChatOpen(true);
        }}
        onStartProCheckout={handleStartProCheckout}
        onOpenOnboarding={() => setOnboardingOpen(true)}
        onSelectCity={handleSelectCity}
        onToggleFollowUser={handleToggleFollowUser}
        onSelectPin={(pin) => {
          setInspectUsername(null);
          setAuthModalOpen(false);
          handleSelectPin(pin);
        }}
        onClose={() => {
          setAuthModalOpen(false);
          setInspectUsername(null);
        }}
        onAuthSuccess={(nextAuth) => {
          saveStoredAuth(nextAuth);
          setAuth(nextAuth);
          showToast(`Signed in as @${nextAuth.username}`, "success");
          if (pendingProCheckoutAfterAuth) {
            setPendingProCheckoutAfterAuth(false);
            setProCheckoutError(null);
            setProBenefitsOpen(true);
          }
        }}
        onSignOut={() => {
          saveStoredAuth(null);
          setAuth(null);
          setFollowedUsers(new Set());
          setFollowedRoutes(new Set());
          showToast("Signed out");
        }}
      />

      <NotificationsDrawer
        open={notifOpen}
        notifications={notifications}
        unreadCount={unreadCount}
        isAuthenticated={Boolean(auth?.deviceToken)}
        lang={lang}
        useEthCalendar={useEthCalendar}
        pushSupported={pushSupported}
        pushPermission={pushPermission}
        onEnablePush={handleEnablePush}
        onClose={() => setNotifOpen(false)}
        onMarkAllRead={handleMarkAllRead}
        onSelectNotification={handleSelectNotification}
        onInspectUser={(username) => {
          setNotifOpen(false);
          setInspectUsername(username);
        }}
        onResolveUpdateRequest={async (notificationId, action) => {
          if (!auth?.deviceToken) return;
          try {
            const res = await resolveUpdateRequest(
              notificationId,
              action,
              auth.deviceToken
            );
            setNotifications((prev) =>
              prev.map((n) =>
                n.id === notificationId ? res.notification : n
              )
            );
            setUnreadCount((c) => Math.max(0, c - 1));
            showToast(
              action === "approve"
                ? lang === "am"
                  ? "ማሻሻያው ጸድቋል (+3 trust)"
                  : "Update request approved"
                : lang === "am"
                  ? "ታልፏል"
                  : "Update request dismissed"
            );
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : "Failed to update request",
              "error"
            );
          }
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <CityPickerModal
        open={cityPickerOpen}
        cities={cities}
        activeCity={activeCity}
        nearestCitySlug={nearestCitySlug}
        gpsCoords={gpsCoords}
        lang={lang}
        onSelectCity={handleSelectCity}
        onClose={() => setCityPickerOpen(false)}
      />

      <AiNavigatorDrawer
        open={aiOpen}
        city={activeCity}
        lang={lang}
        gpsCoords={gpsCoords}
        token={auth?.deviceToken}
        isPro={auth?.plan === "pro"}
        onClose={() => setAiOpen(false)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onStartProCheckout={() => setProBenefitsOpen(true)}
        onExecuteActions={(actions: AiUiAction[]) => {
          for (const act of actions) {
            if (act.type === "show_route") {
              setFromQuery(act.from);
              setToQuery(act.to);
              loadPins(
                center[0],
                center[1],
                act.from,
                act.to,
                activeFilter,
                activeCity.slug,
                auth?.deviceToken
              );
              if (act.legs.length > 0) {
                void showRouteForLegs(act.legs);
              }
              if (act.directPin) {
                setSelectedPin(act.directPin);
              }
              setAiOpen(false);
            } else if (act.type === "focus_location") {
              const nextCenter: [number, number] = [act.lng, act.lat];
              setCenter(nextCenter);
              setMapZoom(14.8);
              setLastQueriedCenter(nextCenter);
              loadPins(
                act.lng,
                act.lat,
                fromQuery,
                toQuery,
                activeFilter,
                activeCity.slug,
                auth?.deviceToken
              );
              if (act.pin) {
                setSelectedPin(act.pin);
              }
              setAiOpen(false);
            } else if (act.type === "pin_created") {
              setPins((prev) => [act.pin, ...prev]);
              setSelectedPin(act.pin);
              setCenter(act.pin.location.coordinates);
              setMapZoom(14.8);
              showToast(lang === "am" ? "ፒኑ ተለጥፏል" : "Pin created via AI", "success");
              setAiOpen(false);
            } else if (act.type === "switch_city") {
              const found = getCityBySlug(act.citySlug);
              if (found) {
                handleSelectCity(found);
              }
            } else if (act.type === "open_screen") {
              setAiOpen(false);
              if (act.screen === "chat") setChatOpen(true);
              else if (act.screen === "notifications") setNotifOpen(true);
              else if (act.screen === "profile" || act.screen === "auth") {
                setAuthModalOpen(true);
              } else if (act.screen === "cities") setCityPickerOpen(true);
              else if (act.screen === "pin_modal") handleOpenQuickPost();
            }
          }
        }}
      />

      <ChatDrawer
        open={chatOpen}
        city={activeCity}
        lang={lang}
        useEthCalendar={useEthCalendar}
        token={auth?.deviceToken ?? null}
        currentUsername={auth?.username ?? null}
        followedUsers={followedUsers}
        nearbyPins={visiblePins}
        gpsCoords={gpsCoords}
        mapCenter={center}
        initialSharePin={pendingChatSharePin}
        onClearInitialSharePin={() => setPendingChatSharePin(null)}
        onClose={() => setChatOpen(false)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onInspectUser={(username) => setInspectUsername(username)}
        onJumpToPin={handleJumpToPinFromChat}
        onStartProCheckout={handleStartProCheckout}
      />

      <OnboardingModal
        open={onboardingOpen}
        lang={lang}
        auth={auth}
        activeCity={activeCity}
        gpsCoords={gpsCoords}
        onClose={handleCloseOnboarding}
        onAuthSuccess={(nextAuth) => {
          saveStoredAuth(nextAuth);
          setAuth(nextAuth);
        }}
        onShowToast={showToast}
      />

      <FeatureTourOverlay
        open={tourOpen}
        lang={lang}
        onClose={handleCloseTour}
      />

      <ProBenefitsModal
        open={proBenefitsOpen}
        lang={lang}
        mode="checkout"
        phoneNumber={proPhoneNumber}
        onChangePhoneNumber={setProPhoneNumber}
        busy={proCheckoutBusy}
        error={proCheckoutError}
        onConfirm={() => {
          if (!auth?.deviceToken) {
            setProBenefitsOpen(false);
            setPendingProCheckoutAfterAuth(true);
            setAuthModalOpen(true);
            return;
          }
          handleStartProCheckoutWithToken(auth.deviceToken, proPhoneNumber);
        }}
        onClose={() => {
          setProBenefitsOpen(false);
          setProCheckoutError(null);
        }}
      />

      {chapaCheckout && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.chapaSimTitle}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-0 md:items-center md:p-4"
        >
          <div className="w-full rounded-t-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 md:max-w-md md:rounded-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
              <div className="flex items-center gap-2">
                <Crown className="h-5 w-5 text-[#2563EB]" />
                <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                  {t.chapaSimTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setChapaCheckout(null)}
                aria-label={t.cancel}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
              {chapaCheckout.mode === "sandbox_sim"
                ? t.chapaSimBody
                : t.chapaTestnetBody}
            </p>

            <div className="mt-3.5 space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">
                  {t.chapaAmountLabel}
                </span>
                <span className="tabular-nums font-extrabold text-[#2563EB]">
                  {chapaCheckout.amountEtb} ETB
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">
                  {t.chapaTxRefLabel}
                </span>
                <span className="tabular-nums truncate font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                  {chapaCheckout.txRef}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              {chapaCheckout.mode === "chapa_testnet" &&
                chapaCheckout.checkoutUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      window.open(
                        chapaCheckout.checkoutUrl,
                        "_blank",
                        "noopener,noreferrer"
                      )
                    }
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#3B82F6] bg-[#3B82F6]/10 px-4 py-2.5 text-xs font-bold text-[#2563EB] hover:bg-[#3B82F6]/20"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{t.chapaOpenCheckoutBtn}</span>
                  </button>
                )}

              <button
                type="button"
                disabled={chapaVerifying}
                onClick={handleVerifyChapaPayment}
                className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                {chapaVerifying
                  ? t.chapaVerifying
                  : chapaCheckout.mode === "sandbox_sim"
                    ? t.chapaConfirmPayBtn
                    : t.chapaVerifyBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
