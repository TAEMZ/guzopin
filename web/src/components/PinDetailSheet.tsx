"use client";

import { useEffect, useState, type PointerEvent as ReactPointerEvent } from "react";
import { UserAvatar } from "./UserAvatar";
import {
  AlertTriangle,
  ArrowLeft,
  BellPlus,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Footprints,
  Link2,
  MapPin,
  MessageSquare,
  Moon,
  Navigation,
  Pencil,
  Plus,
  Route,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Ticket,
  Trash2,
  TrendingUp,
  UserCheck,
  UserPlus,
} from "lucide-react";
import {
  toRouteFollowKey,
  type AppLang,
  type CityDTO,
  type FareEstimateDTO,
  type FareVerdict,
  type PinDTO,
  type QueueStatus,
  type ReactionType,
  type RouteSuggestionResult,
  type SavedCommuteDTO,
} from "@/lib/types";
import { fetchFareEstimate } from "@/lib/api";
import { toEthiopianDateTime } from "@/lib/ethiopian-calendar";
import { formatPinTimestamp, getStrings } from "@/lib/i18n";
import {
  formatDistance,
  formatFareEtb,
  getTierColor,
  LIVE_ALERT_META,
  QUEUE_STATUS_META,
  QUEUE_STATUS_ORDER,
  TRANSPORT_META,
} from "@/lib/ui-helpers";

export type MobileSheetState = "collapsed" | "half" | "full";

interface PinDetailSheetProps {
  pins: PinDTO[];
  loading: boolean;
  selectedPin: PinDTO | null;
  routeSuggestion: RouteSuggestionResult | null;
  activeCity: CityDTO;
  lang: AppLang;
  useEthCalendar: boolean;
  currentUsername: string | null;
  followedUsers: Set<string>;
  followedRoutes: Set<string>;
  commutes?: SavedCommuteDTO[];
  activeFromQuery?: string;
  activeToQuery?: string;
  mobileState?: MobileSheetState;
  onMobileStateChange?: (state: MobileSheetState) => void;
  onSelectPin: (pin: PinDTO | null) => void;
  onReact: (
    pinId: string,
    type: ReactionType,
    options?: { queueStatus?: QueueStatus; fareVerdict?: FareVerdict }
  ) => Promise<void>;
  onToggleFollowUser: (username: string) => Promise<void>;
  onToggleFollowRoute: (fromPlace: string, toPlace: string) => Promise<void>;
  onApplyCommute?: (fromPlace: string, toPlace: string) => void;
  onSaveCommute?: (label: string, fromPlace: string, toPlace: string) => Promise<void>;
  onDeleteCommute?: (id: string) => Promise<void>;
  onOpenQuickPost: (prefillPin?: PinDTO) => void;
  onInspectUser?: (username: string) => void;
  onShareInChat?: (pin: PinDTO) => void;
  onShowRouteOnMap?: (legs: PinDTO[]) => void;
  onUpdatePin?: (
    pinId: string,
    payload: {
      fromPlace: string;
      toPlace: string;
      landmark: string;
      fareMinEtb: number | null;
      fareMaxEtb: number | null;
      lastTaxiTime: string | null;
      wellLitNight: boolean;
    }
  ) => Promise<void>;
  onDeletePin?: (pinId: string) => Promise<void>;
  onRequestUpdate?: (pinId: string, note: string) => Promise<void>;
  onNotify?: (message: string) => void;
}

interface PatronusSpotCardProps {
  pin: PinDTO;
  lang: AppLang;
  useEthCalendar: boolean;
  onSelect: (pin: PinDTO) => void;
}

function PatronusSpotCard({
  pin,
  lang,
  useEthCalendar,
  onSelect,
}: PatronusSpotCardProps) {
  const [tilt, setTilt] = useState({
    rx: 0,
    ry: 0,
    px: 50,
    py: 50,
    active: false,
  });

  const t = getStrings(lang);
  const tMeta = TRANSPORT_META[pin.transportType];
  const fare = formatFareEtb(pin.fareMinEtb, pin.fareMaxEtb);
  const routeDist = formatDistance(pin.routeDistanceMeters);
  const terminalDist = formatDistance(pin.distanceMeters);
  const alertMeta =
    pin.kind === "live_alert" && pin.alertType
      ? LIVE_ALERT_META[pin.alertType]
      : null;

  function handlePointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setTilt({
      rx: (0.5 - ny) * 8,
      ry: (nx - 0.5) * 8,
      px: nx * 100,
      py: ny * 100,
      active: true,
    });
  }

  function handlePointerLeave() {
    setTilt({ rx: 0, ry: 0, px: 50, py: 50, active: false });
  }

  return (
    <div style={{ perspective: "900px" }}>
      <button
        type="button"
        onClick={() => onSelect(pin)}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
          transformStyle: "preserve-3d",
          transition: tilt.active
            ? "none"
            : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
          boxShadow:
            "inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 8px 20px -10px rgba(10, 20, 36, 0.35)",
        }}
        className="relative flex w-full items-center gap-3 overflow-hidden rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-3 text-left transition-colors hover:border-[var(--border-active)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        {/* Subtle misty background image + cool white atmospheric sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <img
            src="/icons/transport/highway_bg.jpg"
            alt=""
            className="h-full w-full object-cover"
            style={{ opacity: "var(--patronus-bg-opacity)" }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(125deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.14) 48%, rgba(148,163,184,0.04) 100%)",
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle 140px at 16% 50%, color-mix(in srgb, ${tMeta.color} 15%, transparent), transparent 72%)`,
            }}
          />
        </div>

        {/* Left: clean floating vehicle cutout */}
        <div className="relative flex h-[56px] w-[76px] shrink-0 items-center justify-center">
          <img
            src={`/icons/transport/${pin.transportType}.png`}
            alt={t.transport[pin.transportType].shortLabel}
            className="pointer-events-none h-[54px] w-[74px] object-contain"
            style={{
              filter: "drop-shadow(0 8px 12px rgba(0, 0, 0, 0.42))",
            }}
          />
        </div>

        {/* Middle: uppercase transport type, bold route, green fare pill + walk min */}
        <div className="relative min-w-0 flex-1">
          <p className="truncate text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {t.transport[pin.transportType].shortLabel}
          </p>

          <p className="mt-0.5 truncate text-[15px] font-bold tracking-tight text-[var(--text-primary)]">
            {pin.fromPlace} → {pin.toPlace}
          </p>

          <div className="mt-1.5 flex items-center gap-2.5">
            {fare ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#1F6F50]/60 bg-[#14402E] px-2.5 py-0.5 text-[11px] font-bold text-[#E6F4EC] tabular-nums">
                <Ticket className="h-3 w-3 shrink-0" />
                <span>{fare}</span>
              </span>
            ) : alertMeta && pin.alertType ? (
              <span
                style={{
                  color: alertMeta.color,
                  borderColor: `color-mix(in srgb, ${alertMeta.color} 40%, transparent)`,
                  backgroundColor: `color-mix(in srgb, ${alertMeta.color} 12%, transparent)`,
                }}
                className="inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
              >
                {t.alerts[pin.alertType].label}
              </span>
            ) : pin.landmark ? (
              <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                {pin.landmark}
              </span>
            ) : null}

            {terminalDist !== null && (
              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                <Footprints className="h-3 w-3" />
                <span>
                  {lang === "am"
                    ? `ተርሚናል ${terminalDist}`
                    : `Terminal ${terminalDist} away`}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Right: route distance top + circular chevron bottom */}
        <div className="relative flex shrink-0 flex-col items-end justify-between self-stretch py-0.5">
          <span className="tabular-nums text-[12px] font-semibold text-[var(--text-secondary)]">
            {routeDist ?? ""}
          </span>
          <span className="mt-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/5 text-[var(--text-secondary)] dark:bg-white/10">
            <ChevronRight className="h-4 w-4" />
          </span>
        </div>
      </button>
    </div>
  );
}

interface RouteConnectorProps {
  fromPlace: string;
  toPlace: string;
  modeColor: string;
  fareText?: string | null;
  modeLabel?: string;
  variant?: "compact" | "detail";
}

function RouteConnector({
  fromPlace,
  toPlace,
  modeColor,
  fareText,
  modeLabel,
  variant = "compact",
}: RouteConnectorProps) {
  if (variant === "detail") {
    return (
      <div className="mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
        <div className="flex items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full border-2 bg-[var(--bg-card)]"
            style={{ borderColor: modeColor }}
          />
          <span className="min-w-0 truncate text-base font-bold text-[var(--text-primary)]">
            {fromPlace}
          </span>
        </div>

        <div className="my-1 flex items-center gap-2.5">
          <div className="flex w-2.5 shrink-0 justify-center">
            <span
              className="h-6 w-[2px] rounded-full"
              style={{ backgroundColor: modeColor }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {modeLabel && (
              <span
                className="text-[11px] font-semibold"
                style={{ color: modeColor }}
              >
                {modeLabel}
              </span>
            )}
            {fareText && (
              <span className="tabular-nums rounded-full border border-[var(--anbessa-amber)]/35 bg-[var(--anbessa-amber)]/10 px-2 py-0.5 text-[11px] font-bold text-[var(--anbessa-amber)]">
                {fareText}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: modeColor }}
          />
          <span className="min-w-0 truncate text-base font-bold text-[var(--text-primary)]">
            {toPlace}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
      <span
        className="h-2 w-2 shrink-0 rounded-full border-2 bg-[var(--bg-card)]"
        style={{ borderColor: modeColor }}
      />
      <span className="min-w-0 max-w-[40%] truncate">{fromPlace}</span>
      <span
        className="h-[2px] min-w-[10px] flex-1 rounded-full"
        style={{ backgroundColor: modeColor }}
      />
      {fareText && (
        <span className="tabular-nums shrink-0 rounded-full border border-[var(--anbessa-amber)]/35 bg-[var(--anbessa-amber)]/10 px-1.5 py-0.5 text-[10px] font-bold leading-none text-[var(--anbessa-amber)]">
          {fareText}
        </span>
      )}
      <span
        className="h-[2px] min-w-[10px] flex-1 rounded-full"
        style={{ backgroundColor: modeColor }}
      />
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: modeColor }}
      />
      <span className="min-w-0 max-w-[40%] truncate">{toPlace}</span>
    </div>
  );
}

export function PinDetailSheet({
  pins,
  loading,
  selectedPin,
  routeSuggestion,
  activeCity,
  lang,
  useEthCalendar,
  currentUsername,
  followedUsers,
  followedRoutes,
  commutes = [],
  activeFromQuery = "",
  activeToQuery = "",
  mobileState: controlledMobileState,
  onMobileStateChange,
  onSelectPin,
  onReact,
  onToggleFollowUser,
  onToggleFollowRoute,
  onApplyCommute,
  onSaveCommute,
  onDeleteCommute,
  onOpenQuickPost,
  onInspectUser,
  onShareInChat,
  onShowRouteOnMap,
  onUpdatePin,
  onDeletePin,
  onRequestUpdate,
  onNotify,
}: PinDetailSheetProps) {
  const t = getStrings(lang);

  const [internalMobileState, setInternalMobileState] =
    useState<MobileSheetState>("half");
  const mobileState = controlledMobileState ?? internalMobileState;
  const setMobileState = (next: MobileSheetState) => {
    setInternalMobileState(next);
    onMobileStateChange?.(next);
  };
  const [reactingType, setReactingType] = useState<string | null>(null);
  const [followBusy, setFollowBusy] = useState<string | null>(null);
  const [fareEstimate, setFareEstimate] = useState<FareEstimateDTO | null>(null);
  const [savingCommute, setSavingCommute] = useState(false);
  const [showCommuteForm, setShowCommuteForm] = useState(false);
  const [commuteLabel, setCommuteLabel] = useState("");
  const [editingPin, setEditingPin] = useState(false);
  const [editFrom, setEditFrom] = useState("");
  const [editTo, setEditTo] = useState("");
  const [editLandmark, setEditLandmark] = useState("");
  const [editFareMin, setEditFareMin] = useState("");
  const [editFareMax, setEditFareMax] = useState("");
  const [editLastTaxi, setEditLastTaxi] = useState("");
  const [editWellLit, setEditWellLit] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [requestNote, setRequestNote] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);

  useEffect(() => {
    setEditingPin(false);
    setConfirmDelete(false);
    setShowRequestForm(false);
    setRequestNote("");
    if (selectedPin) {
      setEditFrom(selectedPin.fromPlace);
      setEditTo(selectedPin.toPlace);
      setEditLandmark(selectedPin.landmark);
      setEditFareMin(
        selectedPin.fareMinEtb !== null ? String(selectedPin.fareMinEtb) : ""
      );
      setEditFareMax(
        selectedPin.fareMaxEtb !== null ? String(selectedPin.fareMaxEtb) : ""
      );
      setEditLastTaxi(selectedPin.lastTaxiTime ?? "");
      setEditWellLit(selectedPin.wellLitNight);
    }
  }, [selectedPin?.id]);

  useEffect(() => {
    if (!selectedPin) {
      setFareEstimate(null);
      return;
    }
    let cancelled = false;
    fetchFareEstimate(
      selectedPin.citySlug || activeCity.slug,
      selectedPin.fromPlace,
      selectedPin.toPlace,
      selectedPin.transportType
    )
      .then((res) => {
        if (!cancelled) setFareEstimate(res);
      })
      .catch(() => {
        if (!cancelled) setFareEstimate(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPin, activeCity.slug]);

  const expandMobileSheet = () => {
    setMobileState(mobileState === "collapsed" ? "half" : "full");
  };

  const collapseMobileSheet = () => {
    setMobileState(mobileState === "full" ? "half" : "collapsed");
  };

  const mobileHeightClass =
    mobileState === "collapsed"
      ? "h-[64px] overflow-hidden pb-[env(safe-area-inset-bottom)]"
      : mobileState === "half"
        ? "h-[48dvh] overflow-hidden pb-[env(safe-area-inset-bottom)]"
        : "h-[76dvh] overflow-hidden pb-[env(safe-area-inset-bottom)]";

  const handleReact = async (
    pinId: string,
    type: ReactionType,
    options?: { queueStatus?: QueueStatus; fareVerdict?: FareVerdict },
    busyKey?: string
  ) => {
    setReactingType(busyKey ?? type);
    try {
      await onReact(pinId, type, options);
    } finally {
      setReactingType(null);
    }
  };

  const handleSaveCurrentCommute = async (labelToUse: string) => {
    if (!onSaveCommute || !activeFromQuery.trim() || !activeToQuery.trim()) return;
    setSavingCommute(true);
    try {
      await onSaveCommute(
        labelToUse.trim() || t.homeLabel,
        activeFromQuery.trim(),
        activeToQuery.trim()
      );
      setCommuteLabel("");
      setShowCommuteForm(false);
    } finally {
      setSavingCommute(false);
    }
  };

  const handleFollowUser = async (username: string) => {
    setFollowBusy(`user:${username.trim().toLowerCase()}`);
    try {
      await onToggleFollowUser(username);
    } finally {
      setFollowBusy(null);
    }
  };

  const handleFollowRoute = async (fromPlace: string, toPlace: string) => {
    const key = toRouteFollowKey(fromPlace, toPlace);
    setFollowBusy(`route:${key}`);
    try {
      await onToggleFollowRoute(fromPlace, toPlace);
    } finally {
      setFollowBusy(null);
    }
  };

  const handleCopyPinLink = async (pin: PinDTO) => {
    const shareUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/?pin=${encodeURIComponent(pin.id)}`
        : `https://guzopin.app/?pin=${encodeURIComponent(pin.id)}`;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        onNotify?.(t.linkCopiedToast);
      }
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSharePin = async (pin: PinDTO) => {
    const fareText =
      formatFareEtb(pin.fareMinEtb, pin.fareMaxEtb) ?? t.fareNotSet;
    const modeLabel = t.transport[pin.transportType].label;
    const eth = toEthiopianDateTime(pin.lastConfirmedAt);
    const timeText =
      lang === "am"
        ? `${eth.formattedAm} ${eth.timeAm}`
        : `${eth.formattedEn} ${eth.timeEn}`;
    const shareUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/?pin=${encodeURIComponent(pin.id)}`
        : `https://guzopin.app/?pin=${encodeURIComponent(pin.id)}`;

    const snippet =
      lang === "am"
        ? `ጉዞፒን (${modeLabel})\n${pin.fromPlace} ወደ ${pin.toPlace}\nታሪፍ: ${fareText}\nምልክት: ${pin.landmark}\nየተረጋገጠ: ${timeText}\n${shareUrl}`
        : `GuzoPin (${modeLabel})\n${pin.fromPlace} to ${pin.toPlace}\nFare: ${fareText}\nLandmark: ${pin.landmark}\nConfirmed: ${timeText}\n${shareUrl}`;

    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: `${pin.fromPlace} to ${pin.toPlace}`,
          text: snippet,
          url: shareUrl,
        });
      } else if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(snippet);
        onNotify?.(t.copiedShare);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(snippet);
          onNotify?.(t.copiedShare);
        } catch {
          // Ignore clipboard failure
        }
      }
    }
  };

  const cityDisplay = lang === "am" ? activeCity.nameAm : activeCity.name;

  return (
    <aside
      aria-label={t.boardingSpots}
      className={`fixed bottom-0 left-0 right-0 z-20 flex flex-col border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] transition-[height] duration-200 md:bottom-4 md:left-4 md:right-auto md:top-[184px] md:h-auto md:w-[400px] md:rounded-xl md:border lg:w-[420px] ${mobileHeightClass}`}
    >
      {/* Mobile drag/toggle handle + quick Pin button */}
      <div className="flex w-full items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3 md:hidden">
        <button
          type="button"
          onClick={() =>
            setMobileState(mobileState === "collapsed" ? "half" : "collapsed")
          }
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span className="h-1.5 w-8 shrink-0 rounded-full bg-[var(--text-muted)]/40" />
          <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {selectedPin
              ? `${selectedPin.fromPlace} - ${selectedPin.toPlace}`
              : `${t.nearbySpots} (${pins.length})`}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenQuickPost();
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--minibus-cobalt)] bg-[var(--minibus-cobalt)] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.pinShort}</span>
          </button>
          {mobileState !== "full" && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                expandMobileSheet();
              }}
              aria-label="Expand sheet"
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)]"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
          )}
          {mobileState !== "collapsed" && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                collapseMobileSheet();
              }}
              aria-label="Collapse sheet"
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)]"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Desktop header */}
      <div className="hidden items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3 md:flex">
        {selectedPin ? (
          <button
            type="button"
            onClick={() => onSelectPin(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--minibus-cobalt)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.allNearbySpots}
          </button>
        ) : (
          <span className="text-sm font-semibold text-[var(--text-primary)]">
            {t.boardingSpots}{" "}
            <span className="tabular-nums text-[var(--text-muted)]">
              ({pins.length})
            </span>
          </span>
        )}
        <span className="tabular-nums text-xs font-medium text-[var(--text-muted)]">
          {cityDisplay}
        </span>
      </div>

      {/* Scrollable body */}
      <div className="no-scrollbar flex-1 overflow-y-auto">
        {selectedPin ? (
          <div className="space-y-4 p-4">
            {/* Top floating pill bar: Mobile back + Share / Copy / Chat */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onSelectPin(null)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] shadow-sm transition-colors hover:bg-[var(--bg-subtle)] md:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t.backToList}
              </button>
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopyPinLink(selectedPin)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>{t.copyLinkBtn}</span>
                </button>
                {onShareInChat && (
                  <button
                    type="button"
                    onClick={() => onShareInChat(selectedPin)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-3 py-1.5 text-xs font-semibold text-[#2563EB] transition-colors hover:bg-[#3B82F6]/15 dark:text-[#60A5FA]"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>{t.shareInChatBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSharePin(selectedPin)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{t.shareSpot}</span>
                </button>
              </div>
            </div>

            {/* 1. Sculptural Transit Boarding Pass Hero */}
            {(() => {
              const modeColor = TRANSPORT_META[selectedPin.transportType].color;
              const fareStr =
                formatFareEtb(selectedPin.fareMinEtb, selectedPin.fareMaxEtb) ??
                t.fareNotSet;
              const routeDistStr =
                formatDistance(selectedPin.routeDistanceMeters) ?? t.onMapLabel;
              const terminalDistStr = formatDistance(selectedPin.distanceMeters);
              const walkMins =
                selectedPin.distanceMeters != null &&
                Number.isFinite(selectedPin.distanceMeters)
                  ? Math.max(1, Math.round(selectedPin.distanceMeters / 80))
                  : null;
              const eth = toEthiopianDateTime(selectedPin.lastConfirmedAt);

              return (
                <div
                  style={{
                    boxShadow:
                      "inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 14px 30px -16px rgba(10, 20, 36, 0.45)",
                  }}
                  className="relative overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-card)]"
                >
                  {/* Atmospheric mist + mode glow */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 overflow-hidden"
                  >
                    <img
                      src="/icons/transport/highway_bg.jpg"
                      alt=""
                      className="h-full w-full object-cover"
                      style={{ opacity: "var(--patronus-bg-opacity)" }}
                    />
                    <div
                      className="absolute inset-0"
                      style={{
                        background: `radial-gradient(circle 200px at 88% 28%, color-mix(in srgb, ${modeColor} 18%, transparent), transparent 72%)`,
                      }}
                    />
                  </div>

                  {/* Top ticket section: badges + route spine + 3D vehicle */}
                  <div className="relative p-4 pb-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={{
                            color: modeColor,
                            backgroundColor: `color-mix(in srgb, ${modeColor} 14%, transparent)`,
                          }}
                        >
                          {t.transport[selectedPin.transportType].label}
                        </span>
                        {selectedPin.kind === "live_alert" &&
                          selectedPin.alertType && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                              style={{
                                color:
                                  LIVE_ALERT_META[selectedPin.alertType].color,
                                backgroundColor: `color-mix(in srgb, ${LIVE_ALERT_META[selectedPin.alertType].color} 14%, transparent)`,
                              }}
                            >
                              <AlertTriangle className="h-3 w-3" />
                              {t.alerts[selectedPin.alertType].label}
                            </span>
                          )}
                        {selectedPin.wellLitNight && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--confirm-pine)]/12 px-2.5 py-0.5 text-[11px] font-medium text-[var(--confirm-pine)]">
                            <Moon className="h-3 w-3" />
                            {t.wellLitNight}
                          </span>
                        )}
                      </div>
                      <span className="tabular-nums text-[11px] font-medium text-[var(--text-muted)]">
                        {formatPinTimestamp(
                          selectedPin.lastConfirmedAt,
                          lang,
                          useEthCalendar
                        )}
                      </span>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between gap-3">
                      {/* Vertical route spine */}
                      <div className="flex min-w-0 flex-1 items-stretch gap-3">
                        <div className="flex flex-col items-center py-1">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border-2 bg-[var(--bg-card)]"
                            style={{ borderColor: modeColor }}
                          />
                          <span
                            className="my-1 w-[2px] flex-1 rounded-full opacity-60"
                            style={{ backgroundColor: modeColor }}
                          />
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: modeColor }}
                          />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
                          <p className="truncate text-[17px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
                            {selectedPin.fromPlace}
                          </p>
                          <p className="truncate text-[17px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
                            {selectedPin.toPlace}
                          </p>
                        </div>
                      </div>

                      {/* Floating 3D vehicle cutout */}
                      <div className="flex h-16 w-20 shrink-0 items-center justify-center">
                        <img
                          src={`/icons/transport/${selectedPin.transportType}.png`}
                          alt={t.transport[selectedPin.transportType].shortLabel}
                          className="h-14 w-20 object-contain"
                          style={{
                            filter:
                              "drop-shadow(0 10px 14px rgba(0, 0, 0, 0.38))",
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Perforated ticket divider */}
                  <div className="relative flex items-center">
                    <span className="h-4 w-2.5 -ml-px rounded-r-full border border-l-0 border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
                    <div className="flex-1 border-t border-dashed border-[var(--border-hairline)]" />
                    <span className="h-4 w-2.5 -mr-px rounded-l-full border border-r-0 border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
                  </div>

                  {/* Ticket stub footer: Hero Fare + Route Distance + Ethiopian Date */}
                  <div className="relative flex items-end justify-between gap-3 px-4 py-3">
                    <div>
                      <div className="text-[10.5px] font-medium text-[var(--text-muted)]">
                        {t.fareLabel}
                      </div>
                      <div className="tabular-nums mt-0.5 text-[20px] font-bold leading-none tracking-tight text-[var(--anbessa-amber)]">
                        {fareStr}
                      </div>
                    </div>

                    <div className="flex flex-col items-end text-right">
                      <div className="text-[10.5px] font-medium text-[var(--text-muted)]">
                        {lang === "am" ? "የመንገድ ርቀት" : "Route distance"}
                      </div>
                      <div className="tabular-nums mt-0.5 text-[15px] font-bold text-[var(--text-primary)]">
                        {routeDistStr}
                      </div>
                      <span className="tabular-nums mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                        {lang === "am"
                          ? `${eth.formattedAm} · ${eth.timeAm}`
                          : `${eth.formattedEn} · ${eth.timeEn}`}
                      </span>
                    </div>
                  </div>

                  {terminalDistStr && (
                    <div className="relative flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-4 py-2 text-[11.5px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                        <Footprints className="h-3.5 w-3.5 text-[#3B82F6]" />
                        {lang === "am"
                          ? `ተርሚናሉ ከእርስዎ ${terminalDistStr} ይርቃል`
                          : `Terminal is ${terminalDistStr} away from your location`}
                      </span>
                      {walkMins !== null && (
                        <span className="tabular-nums font-semibold text-[var(--text-muted)]">
                          ~{walkMins} min
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* 2. Landmark & Corridor Fare Bento */}
            <div className="rounded-2xl bg-[var(--bg-subtle)] p-3.5">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-card)] text-[#3B82F6] shadow-sm">
                  <MapPin className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-[13.5px] leading-relaxed text-[var(--text-primary)]">
                    {selectedPin.landmark}
                  </p>
                  {selectedPin.timeWindows.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {selectedPin.timeWindows.map((tw) => (
                        <span
                          key={tw}
                          className="rounded-full bg-[var(--bg-card)] px-2.5 py-0.5 capitalize text-[var(--text-secondary)]"
                        >
                          {tw.replace("_", " ")}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {fareEstimate && fareEstimate.sampleCount > 0 && (
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
                  <div>
                    <span className="text-[var(--text-muted)]">
                      {t.corridorFare}:{" "}
                    </span>
                    <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                      {formatFareEtb(
                        fareEstimate.medianMinEtb ?? fareEstimate.typicalMinEtb,
                        fareEstimate.medianMaxEtb ?? fareEstimate.typicalMaxEtb
                      ) ?? `${fareEstimate.avgFareEtb ?? "-"} ETB`}
                    </span>
                    <span className="tabular-nums ml-1.5 text-[11px] text-[var(--text-muted)]">
                      ({t.samplesLabel(fareEstimate.sampleCount)})
                    </span>
                  </div>
                  {fareEstimate.surgeDetected && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--signal-crimson)]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--signal-crimson)]">
                      <TrendingUp className="h-3 w-3" />
                      {t.surgeWatch}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* 3. Live Pulse Instrument: Queue Segmented Track + Fare Consensus Bar */}
            <div className="space-y-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
              {/* Queue Segmented Track */}
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {t.queueLabel}
                  </span>
                  <div className="flex items-center gap-1.5 tabular-nums text-[11px]">
                    {selectedPin.queueStatus && (
                      <span
                        style={{
                          color: QUEUE_STATUS_META[selectedPin.queueStatus].color,
                        }}
                        className="font-semibold"
                      >
                        {t.queueStatuses[selectedPin.queueStatus]}
                      </span>
                    )}
                    {selectedPin.queueUpdatedAt && (
                      <span className="text-[var(--text-muted)]">
                        ·{" "}
                        {formatPinTimestamp(
                          selectedPin.queueUpdatedAt,
                          lang,
                          useEthCalendar
                        )}
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1 rounded-full bg-[var(--bg-subtle)] p-1">
                  {QUEUE_STATUS_ORDER.map((qs) => {
                    const active = selectedPin.queueStatus === qs;
                    const color = QUEUE_STATUS_META[qs].color;
                    return (
                      <button
                        key={qs}
                        type="button"
                        disabled={
                          reactingType !== null ||
                          currentUsername === selectedPin.authorUsername
                        }
                        onClick={() =>
                          handleReact(
                            selectedPin.id,
                            "still_here",
                            { queueStatus: qs },
                            `queue:${qs}`
                          )
                        }
                        style={{
                          backgroundColor: active ? color : "transparent",
                          color: active ? "#FFFFFF" : "var(--text-secondary)",
                        }}
                        className="flex items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-[11px] font-semibold transition-all disabled:opacity-50"
                      >
                        {!active && (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                        )}
                        <span className="truncate">{t.queueStatuses[qs]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Fare Consensus Meter */}
              {(() => {
                const fairN = selectedPin.fairCount ?? 0;
                const overN = selectedPin.overpricedCount ?? 0;
                const totalFareVotes = fairN + overN;
                const fairPct =
                  totalFareVotes > 0 ? Math.round((fairN / totalFareVotes) * 100) : 50;

                return (
                  <div className="border-t border-[var(--border-hairline)] pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {t.fareCheckLabel}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={
                            reactingType !== null ||
                            currentUsername === selectedPin.authorUsername
                          }
                          onClick={() =>
                            handleReact(
                              selectedPin.id,
                              "like",
                              { fareVerdict: "fair" },
                              "fare:fair"
                            )
                          }
                          className="tabular-nums rounded-full bg-[var(--confirm-pine)]/10 px-2.5 py-1 text-[11px] font-semibold text-[var(--confirm-pine)] transition-colors hover:bg-[var(--confirm-pine)]/20 disabled:opacity-50"
                        >
                          {t.fairLabel} ({fairN})
                        </button>
                        <button
                          type="button"
                          disabled={
                            reactingType !== null ||
                            currentUsername === selectedPin.authorUsername
                          }
                          onClick={() =>
                            handleReact(
                              selectedPin.id,
                              "dislike",
                              { fareVerdict: "overpriced" },
                              "fare:overpriced"
                            )
                          }
                          className="tabular-nums rounded-full bg-[var(--signal-crimson)]/10 px-2.5 py-1 text-[11px] font-semibold text-[var(--signal-crimson)] transition-colors hover:bg-[var(--signal-crimson)]/20 disabled:opacity-50"
                        >
                          {t.overpricedLabel} ({overN})
                        </button>
                      </div>
                    </div>
                    {totalFareVotes > 0 && (
                      <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--signal-crimson)]/25">
                        <div
                          className="h-full rounded-full bg-[var(--confirm-pine)] transition-all duration-300"
                          style={{ width: `${fairPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* 4. Verification Dock: Prominent Still Here + Like / Wrong */}
            <div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={
                    reactingType !== null ||
                    currentUsername === selectedPin.authorUsername
                  }
                  onClick={() => handleReact(selectedPin.id, "still_here")}
                  className={`inline-flex flex-[1.4] items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    selectedPin.myReaction === "still_here"
                      ? "bg-[var(--confirm-pine)] text-white shadow-sm"
                      : "border border-[var(--confirm-pine)]/35 bg-[var(--confirm-pine)]/12 text-[var(--confirm-pine)] hover:bg-[var(--confirm-pine)]/20"
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t.stillHere}</span>
                </button>

                <button
                  type="button"
                  disabled={
                    reactingType !== null ||
                    currentUsername === selectedPin.authorUsername
                  }
                  onClick={() => handleReact(selectedPin.id, "like")}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    selectedPin.myReaction === "like"
                      ? "border-[var(--minibus-cobalt)] bg-[var(--minibus-cobalt)] text-white"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  <span className="tabular-nums">{selectedPin.likesCount}</span>
                </button>

                <button
                  type="button"
                  disabled={
                    reactingType !== null ||
                    currentUsername === selectedPin.authorUsername
                  }
                  onClick={() => handleReact(selectedPin.id, "dislike")}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    selectedPin.myReaction === "dislike"
                      ? "border-[var(--signal-crimson)] bg-[var(--signal-crimson)] text-white"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                  <span className="tabular-nums">
                    {selectedPin.dislikesCount}
                  </span>
                </button>
              </div>
              {currentUsername === selectedPin.authorUsername && (
                <p className="mt-1.5 text-center text-[11px] text-[var(--text-muted)]">
                  {t.ownSpotNote}
                </p>
              )}
            </div>

            {/* 5. Compact Pinner & Corridor Actions */}
            <div className="rounded-2xl bg-[var(--bg-subtle)] p-3.5">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onInspectUser?.(selectedPin.authorUsername)}
                    className="shrink-0 rounded-full"
                    aria-label={`@${selectedPin.authorUsername}`}
                  >
                    <UserAvatar username={selectedPin.authorUsername} size={38} />
                  </button>
                  <div>
                    <button
                      type="button"
                      onClick={() => onInspectUser?.(selectedPin.authorUsername)}
                      className="text-left text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--minibus-cobalt)] hover:underline"
                    >
                      @{selectedPin.authorUsername}
                    </button>
                    <div className="flex items-center gap-1.5 text-[11.5px]">
                      <span
                        className="font-semibold"
                        style={{ color: getTierColor(selectedPin.authorTier) }}
                      >
                        {t.tiers[selectedPin.authorTier] ?? selectedPin.authorTier}
                      </span>
                      <span className="tabular-nums text-[var(--text-muted)]">
                        · {t.trustLabel(selectedPin.authorTrustScore)}
                      </span>
                    </div>
                  </div>
                </div>

                {currentUsername !== selectedPin.authorUsername && (
                  <button
                    type="button"
                    disabled={
                      followBusy ===
                      `user:${selectedPin.authorUsername.trim().toLowerCase()}`
                    }
                    onClick={() =>
                      handleFollowUser(selectedPin.authorUsername)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      followedUsers.has(
                        selectedPin.authorUsername.trim().toLowerCase()
                      )
                        ? "border-[var(--border-active)] bg-[var(--bg-active)] text-[var(--text-on-active)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                    }`}
                  >
                    {followedUsers.has(
                      selectedPin.authorUsername.trim().toLowerCase()
                    ) ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5" />
                        {t.following}
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5" />
                        {t.followUser(selectedPin.authorUsername)}
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={
                    followBusy ===
                    `route:${toRouteFollowKey(
                      selectedPin.fromPlace,
                      selectedPin.toPlace
                    )}`
                  }
                  onClick={() =>
                    handleFollowRoute(selectedPin.fromPlace, selectedPin.toPlace)
                  }
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    followedRoutes.has(
                      toRouteFollowKey(
                        selectedPin.fromPlace,
                        selectedPin.toPlace
                      )
                    )
                      ? "border-[var(--minibus-cobalt)] bg-[var(--minibus-cobalt)] text-white"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                  }`}
                >
                  <Route className="h-3.5 w-3.5" />
                  {followedRoutes.has(
                    toRouteFollowKey(selectedPin.fromPlace, selectedPin.toPlace)
                  )
                    ? t.followingCorridor
                    : t.followRoute}
                </button>

                <button
                  type="button"
                  onClick={() => onOpenQuickPost(selectedPin)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--anbessa-amber)]/35 bg-[var(--anbessa-amber)]/10 px-3 py-1.5 text-xs font-semibold text-[var(--anbessa-amber)] transition-colors hover:bg-[var(--anbessa-amber)]/20"
                >
                  <BellPlus className="h-3.5 w-3.5" />
                  {t.postLiveAlert}
                </button>

                {currentUsername === selectedPin.authorUsername ? (
                  <>
                    {onUpdatePin && (
                      <button
                        type="button"
                        onClick={() => setEditingPin((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[var(--minibus-cobalt)]" />
                        {lang === "am" ? "አርትዕ" : "Edit"}
                      </button>
                    )}
                    {onDeletePin && !confirmDelete && (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-500 hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </>
                ) : (
                  onRequestUpdate && (
                    <button
                      type="button"
                      onClick={() => setShowRequestForm((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-[var(--minibus-cobalt)]" />
                      {lang === "am" ? "ማሻሻያ ጠይቅ" : "Request update"}
                    </button>
                  )
                )}
              </div>

              {currentUsername === selectedPin.authorUsername &&
                onDeletePin &&
                confirmDelete && (
                  <div className="mt-2.5 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      disabled={editBusy}
                      onClick={async () => {
                        setEditBusy(true);
                        try {
                          await onDeletePin(selectedPin.id);
                        } finally {
                          setEditBusy(false);
                        }
                      }}
                      className="rounded-full bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {lang === "am" ? "እርግጠኛ ነኝ፣ ሰርዝ" : "Confirm delete"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-muted)]"
                    >
                      {t.cancel}
                    </button>
                  </div>
                )}

              {currentUsername === selectedPin.authorUsername &&
                editingPin &&
                onUpdatePin && (
                  <form
                    className="mt-3 space-y-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setEditBusy(true);
                      try {
                        await onUpdatePin(selectedPin.id, {
                          fromPlace: editFrom.trim(),
                          toPlace: editTo.trim(),
                          landmark: editLandmark.trim(),
                          fareMinEtb: editFareMin.trim()
                            ? Number(editFareMin)
                            : null,
                          fareMaxEtb: editFareMax.trim()
                            ? Number(editFareMax)
                            : null,
                          lastTaxiTime: editLastTaxi.trim() || null,
                          wellLitNight: editWellLit,
                        });
                        setEditingPin(false);
                      } finally {
                        setEditBusy(false);
                      }
                    }}
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editFrom}
                        onChange={(e) => setEditFrom(e.target.value)}
                        placeholder={lang === "am" ? "መነሻ" : "From"}
                        required
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                      <input
                        type="text"
                        value={editTo}
                        onChange={(e) => setEditTo(e.target.value)}
                        placeholder={lang === "am" ? "መድረሻ" : "To"}
                        required
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                    </div>
                    <input
                      type="text"
                      value={editLandmark}
                      onChange={(e) => setEditLandmark(e.target.value)}
                      placeholder={lang === "am" ? "ምልክት / ማቆሚያ" : "Landmark"}
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        value={editFareMin}
                        onChange={(e) => setEditFareMin(e.target.value)}
                        placeholder="Min ETB"
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                      <input
                        type="number"
                        value={editFareMax}
                        onChange={(e) => setEditFareMax(e.target.value)}
                        placeholder="Max ETB"
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                      <input
                        type="text"
                        value={editLastTaxi}
                        onChange={(e) => setEditLastTaxi(e.target.value)}
                        placeholder="21:30"
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={editWellLit}
                        onChange={(e) => setEditWellLit(e.target.checked)}
                      />
                      {lang === "am" ? "ማታ ብርሃን አለው" : "Well lit at night"}
                    </label>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPin(false)}
                        className="rounded-full border border-[var(--border-hairline)] px-3 py-1 text-xs text-[var(--text-muted)]"
                      >
                        {t.cancel}
                      </button>
                      <button
                        type="submit"
                        disabled={editBusy}
                        className="rounded-full bg-[var(--minibus-cobalt)] px-3.5 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-60"
                      >
                        {editBusy ? "..." : lang === "am" ? "አስቀምጥ" : "Save"}
                      </button>
                    </div>
                  </form>
                )}

              {currentUsername !== selectedPin.authorUsername &&
                showRequestForm &&
                onRequestUpdate && (
                  <form
                    className="mt-3 space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (requestNote.trim().length < 3) return;
                      setRequestBusy(true);
                      try {
                        await onRequestUpdate(
                          selectedPin.id,
                          requestNote.trim()
                        );
                        setRequestNote("");
                        setShowRequestForm(false);
                      } finally {
                        setRequestBusy(false);
                      }
                    }}
                  >
                    <textarea
                      rows={2}
                      maxLength={280}
                      value={requestNote}
                      onChange={(e) => setRequestNote(e.target.value)}
                      placeholder={
                        lang === "am"
                          ? "ምን ተቀየረ? (ለምሳሌ፡ ታሪፍ 25 ብር ሆኗል)"
                          : "What changed? (e.g. Fare is now 25 ETB or stop moved)"
                      }
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowRequestForm(false)}
                        className="rounded-full border border-[var(--border-hairline)] px-3 py-1 text-xs text-[var(--text-muted)]"
                      >
                        {t.cancel}
                      </button>
                      <button
                        type="submit"
                        disabled={
                          requestBusy || requestNote.trim().length < 3
                        }
                        className="rounded-full bg-[var(--minibus-cobalt)] px-3.5 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {requestBusy
                          ? "..."
                          : lang === "am"
                            ? "ላክ"
                            : "Send request"}
                      </button>
                    </div>
                  </form>
                )}
            </div>
          </div>
        ) : (
          <div>
            {/* Saved Daily Commutes Bar (signed-in users) */}
            {currentUsername &&
              (commutes.length > 0 ||
                (activeFromQuery.trim() && activeToQuery.trim())) && (
                <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-primary)]">
                      <Bookmark className="h-3 w-3 text-[#3B82F6]" />
                      {t.savedCommutesLabel}
                    </span>
                    {activeFromQuery.trim() &&
                      activeToQuery.trim() &&
                      onSaveCommute && (
                        <button
                          type="button"
                          onClick={() => setShowCommuteForm((v) => !v)}
                          className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                        >
                          + {t.saveCommuteLabel}
                        </button>
                      )}
                  </div>

                  {showCommuteForm && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={savingCommute}
                        onClick={() => handleSaveCurrentCommute(t.homeLabel)}
                        className="rounded border border-[#2563EB]/40 bg-[#2563EB]/10 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] hover:bg-[#2563EB]/20"
                      >
                        {t.homeLabel}
                      </button>
                      <button
                        type="button"
                        disabled={savingCommute}
                        onClick={() => handleSaveCurrentCommute(t.workLabel)}
                        className="rounded border border-[#2563EB]/40 bg-[#2563EB]/10 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] hover:bg-[#2563EB]/20"
                      >
                        {t.workLabel}
                      </button>
                      <input
                        type="text"
                        value={commuteLabel}
                        onChange={(e) => setCommuteLabel(e.target.value)}
                        placeholder={t.commuteLabelPlaceholder}
                        className="min-w-0 flex-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-primary)] focus:border-[#2563EB] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={savingCommute || !commuteLabel.trim()}
                        onClick={() => handleSaveCurrentCommute(commuteLabel)}
                        className="rounded bg-[#2563EB] px-2 py-0.5 text-[11px] font-semibold text-white disabled:opacity-50"
                      >
                        {t.addTagLabel}
                      </button>
                    </div>
                  )}

                  {commutes.length > 0 && (
                    <div className="no-scrollbar mt-2 space-y-2">
                      {commutes.map((c) => (
                        <div
                          key={c.id}
                          className="relative flex items-center gap-3 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-sm"
                        >
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 overflow-hidden"
                          >
                            <img
                              src="/icons/transport/highway_bg.jpg"
                              alt=""
                              className="h-full w-full object-cover opacity-20"
                            />
                            <div
                              className="absolute inset-0"
                              style={{
                                background:
                                  "linear-gradient(90deg, var(--bg-surface) 22%, rgba(255,255,255,0.10) 65%, transparent 100%)",
                              }}
                            />
                          </div>
                          <Bookmark className="relative h-5 w-5 shrink-0 fill-[#F59E0B] text-[#F59E0B]" />
                          <button
                            type="button"
                            onClick={() =>
                              onApplyCommute?.(c.fromPlace, c.toPlace)
                            }
                            className="relative min-w-0 flex-1 text-left"
                          >
                            <div className="truncate text-[13px] font-bold text-[var(--text-primary)]">
                              {c.label || t.savedCommutesLabel}
                            </div>
                            <div className="truncate text-[11.5px] text-[var(--text-muted)]">
                              {c.fromPlace} → {c.toPlace}
                            </div>
                          </button>
                          <div className="relative flex shrink-0 items-center gap-1">
                            {onDeleteCommute && (
                              <button
                                type="button"
                                aria-label={`Delete ${c.label}`}
                                onClick={() => onDeleteCommute(c.id)}
                                className="rounded-full p-1 text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--signal-crimson)] dark:hover:bg-white/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Open ${c.label}`}
                              onClick={() =>
                                onApplyCommute?.(c.fromPlace, c.toPlace)
                              }
                              className="rounded-full p-1 text-[var(--text-secondary)]"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

            {/* Multi-leg (>2 and 2-hop) transfer routes or legacy transferHubs */}
            {routeSuggestion &&
              ((routeSuggestion.multiLegRoutes &&
                routeSuggestion.multiLegRoutes.length > 0) ||
                (routeSuggestion.transferRoutes &&
                  routeSuggestion.transferRoutes.length > 0) ||
                routeSuggestion.transferHubs.length > 0) && (
                <div className="border-b border-[var(--border-hairline)] bg-[#3B82F6]/10 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
                    <Navigation className="h-3.5 w-3.5" />
                    {t.suggestedTransfers(
                      routeSuggestion.from,
                      routeSuggestion.to
                    )}
                  </div>
                  <div className="mt-2 space-y-2">
                    {routeSuggestion.multiLegRoutes &&
                    routeSuggestion.multiLegRoutes.length > 0
                      ? routeSuggestion.multiLegRoutes
                          .slice(0, 4)
                          .map((mr, idx) => {
                            const combinedFare = formatFareEtb(
                              mr.combinedFareMinEtb,
                              mr.combinedFareMaxEtb
                            );
                            return (
                              <div
                                key={`ml-${idx}-${mr.legs.map((l) => l.id).join("-")}`}
                                className="rounded-lg border border-[#3B82F6]/30 bg-[var(--bg-card)] p-2.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-[var(--text-primary)]">
                                    {mr.totalHops} {lang === "am" ? "ደረጃዎች" : "legs"}:{" "}
                                    {mr.hubs.join(" → ")}
                                    {mr.totalDistanceKm != null && (
                                      <span className="ml-1.5 font-semibold text-[#60A5FA]">
                                        • ~{mr.totalDistanceKm} km
                                      </span>
                                    )}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    {combinedFare && (
                                      <span className="tabular-nums bg-gradient-to-r from-[#2563EB] to-[#64748B] bg-clip-text font-black text-transparent">
                                        {combinedFare}
                                      </span>
                                    )}
                                    {onShowRouteOnMap && (
                                      <button
                                        type="button"
                                        onClick={() => onShowRouteOnMap(mr.legs)}
                                        className="rounded-md bg-[#2563EB] px-2 py-0.5 text-[10.5px] font-bold text-white hover:bg-[#1D4ED8]"
                                      >
                                        {lang === "am" ? "ካርታ ላይ አሳይ" : "Map"}
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <div className="mt-1.5 space-y-1">
                                  {mr.legs.map((leg, lIdx) => (
                                    <button
                                      key={leg.id}
                                      type="button"
                                      onClick={() => onSelectPin(leg)}
                                      className="flex w-full items-center justify-between gap-2 rounded border border-[var(--border-hairline)] px-2 py-1 text-left hover:bg-[var(--bg-surface)]"
                                    >
                                      <span className="min-w-0 truncate text-[var(--text-primary)]">
                                        {lIdx + 1}. {leg.fromPlace} →{" "}
                                        {leg.toPlace}
                                        {leg.isReverse && (
                                          <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-500">
                                            {lang === "am"
                                              ? "መመለሻ (ያልተረጋገጠ)"
                                              : "Return (unconfirmed)"}
                                          </span>
                                        )}
                                      </span>
                                      <span className="tabular-nums shrink-0 font-semibold text-[#2563EB]">
                                        {formatFareEtb(
                                          leg.fareMinEtb,
                                          leg.fareMaxEtb
                                        ) ??
                                          t.transport[leg.transportType]
                                            .shortLabel}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          })
                      : routeSuggestion.transferRoutes &&
                          routeSuggestion.transferRoutes.length > 0
                        ? routeSuggestion.transferRoutes
                            .slice(0, 3)
                            .map((tr, idx) => {
                              const combinedFare = formatFareEtb(
                                tr.combinedFareMinEtb,
                                tr.combinedFareMaxEtb
                              );
                              return (
                                <div
                                  key={`${tr.transferHub}-${idx}`}
                                  className="rounded-lg border border-[#3B82F6]/30 bg-[var(--bg-card)] p-2.5 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-[var(--text-primary)]">
                                      {t.transferAt(tr.transferHub)}
                                    </span>
                                    <div className="flex items-center gap-2">
                                      {combinedFare && (
                                        <span className="tabular-nums bg-gradient-to-r from-[#2563EB] to-[#64748B] bg-clip-text font-black text-transparent">
                                          {combinedFare}
                                        </span>
                                      )}
                                      {onShowRouteOnMap && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onShowRouteOnMap([tr.leg1, tr.leg2])
                                          }
                                          className="rounded-md bg-[#2563EB] px-2 py-0.5 text-[10.5px] font-bold text-white hover:bg-[#1D4ED8]"
                                        >
                                          {lang === "am" ? "ካርታ" : "Map"}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <div className="mt-1.5 space-y-1">
                                    <button
                                      type="button"
                                      onClick={() => onSelectPin(tr.leg1)}
                                      className="flex w-full items-center justify-between gap-2 rounded border border-[var(--border-hairline)] px-2 py-1 text-left hover:bg-[var(--bg-surface)]"
                                    >
                                      <span className="min-w-0 truncate text-[var(--text-primary)]">
                                        {t.leg1}: {tr.leg1.fromPlace} →{" "}
                                        {tr.leg1.toPlace}
                                      </span>
                                      <span className="tabular-nums shrink-0 font-semibold text-[#2563EB]">
                                        {formatFareEtb(
                                          tr.leg1.fareMinEtb,
                                          tr.leg1.fareMaxEtb
                                        ) ??
                                          t.transport[tr.leg1.transportType]
                                            .shortLabel}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onSelectPin(tr.leg2)}
                                      className="flex w-full items-center justify-between gap-2 rounded border border-[var(--border-hairline)] px-2 py-1 text-left hover:bg-[var(--bg-surface)]"
                                    >
                                      <span className="min-w-0 truncate text-[var(--text-primary)]">
                                        {t.leg2}: {tr.leg2.fromPlace} →{" "}
                                        {tr.leg2.toPlace}
                                      </span>
                                      <span className="tabular-nums shrink-0 font-semibold text-[#2563EB]">
                                        {formatFareEtb(
                                          tr.leg2.fareMinEtb,
                                          tr.leg2.fareMaxEtb
                                        ) ??
                                          t.transport[tr.leg2.transportType]
                                            .shortLabel}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })
                        : routeSuggestion.transferHubs.slice(0, 3).map((hub) => (
                          <div
                            key={hub.hubName}
                            className="rounded-lg border border-[#3B82F6]/30 bg-[var(--bg-card)] p-2.5 text-xs"
                          >
                            <div className="font-semibold text-[var(--text-primary)]">
                              {t.transferAt(hub.hubName)}
                            </div>
                            <div className="mt-1.5 space-y-1">
                              {hub.firstLegPins[0] && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSelectPin(hub.firstLegPins[0])
                                  }
                                  className="flex w-full items-center justify-between rounded border border-[var(--border-hairline)] px-2 py-1 text-left hover:bg-[var(--bg-surface)]"
                                >
                                  <span className="text-[var(--text-primary)]">
                                    {t.leg1}: {hub.firstLegPins[0].fromPlace} →{" "}
                                    {hub.firstLegPins[0].toPlace}
                                  </span>
                                  <span className="tabular-nums font-semibold text-[#2563EB]">
                                    {formatFareEtb(
                                      hub.firstLegPins[0].fareMinEtb,
                                      hub.firstLegPins[0].fareMaxEtb
                                    ) ?? t.viewLabel}
                                  </span>
                                </button>
                              )}
                              {hub.secondLegPins[0] && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSelectPin(hub.secondLegPins[0])
                                  }
                                  className="flex w-full items-center justify-between rounded border border-[var(--border-hairline)] px-2 py-1 text-left hover:bg-[var(--bg-surface)]"
                                >
                                  <span className="text-[var(--text-primary)]">
                                    {t.leg2}: {hub.secondLegPins[0].fromPlace} →{" "}
                                    {hub.secondLegPins[0].toPlace}
                                  </span>
                                  <span className="tabular-nums font-semibold text-[#2563EB]">
                                    {formatFareEtb(
                                      hub.secondLegPins[0].fareMinEtb,
                                      hub.secondLegPins[0].fareMaxEtb
                                    ) ?? t.viewLabel}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                  </div>
                </div>
              )}

            {/* Loading state */}
            {loading && (
              <div className="divide-y divide-[var(--border-hairline)]">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="space-y-2 p-4">
                    <div className="h-4 w-24 rounded bg-[var(--border-hairline)]" />
                    <div className="h-5 w-3/4 rounded bg-[var(--border-hairline)]" />
                    <div className="h-3.5 w-1/2 rounded bg-[var(--border-hairline)]" />
                  </div>
                ))}
              </div>
            )}

            {/* Empty state */}
            {!loading && pins.length === 0 && (
              <div className="p-6 text-center">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {t.noSpotsTitle}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {t.noSpotsBody}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenQuickPost()}
                  className="mt-4 inline-flex items-center justify-center rounded-lg bg-[var(--minibus-cobalt)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  {t.pinASpotHere}
                </button>
              </div>
            )}

            {/* Pins list */}
            {!loading && pins.length > 0 && (
              <ul className="space-y-2.5 p-3">
                {pins.map((pin) => (
                  <li key={pin.id}>
                    <PatronusSpotCard
                      pin={pin}
                      lang={lang}
                      useEthCalendar={useEthCalendar}
                      onSelect={onSelectPin}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
