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
  ChevronUp,
  Clock,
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
  const dist = formatDistance(pin.distanceMeters);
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
      rx: (0.5 - ny) * 16,
      ry: (nx - 0.5) * 16,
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
          backgroundColor: "var(--patronus-card-bg)",
          borderColor: `color-mix(in srgb, ${tMeta.color} 38%, var(--border-hairline))`,
          boxShadow: `0 12px 24px -8px rgba(15, 23, 42, 0.28), 0 4px 10px -2px color-mix(in srgb, ${tMeta.color} 22%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.22)`,
        }}
        className="relative block w-full rounded-2xl border p-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        {/* Back layer: full-bleed misty highway_bg + atmospheric gradient + mid-ground pointer mist */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
        >
          <img
            src="/icons/transport/highway_bg.jpg"
            alt=""
            className="h-full w-full object-cover"
            style={{ opacity: "var(--patronus-bg-opacity)" }}
          />
          <div
            className="absolute inset-0"
            style={{ background: "var(--patronus-overlay)" }}
          />
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle 160px at ${tilt.px.toFixed(1)}% ${tilt.py.toFixed(1)}%, color-mix(in srgb, ${tMeta.color} 22%, transparent), transparent 72%)`,
            }}
          />
        </div>

        {/* Foreground 3D scene */}
        <div
          className="relative flex items-center gap-3"
          style={{ transformStyle: "preserve-3d" }}
        >
          {/* Vehicle cutout stage floating forward at translateZ(26px) */}
          <div
            style={{
              transformStyle: "preserve-3d",
              borderColor: "var(--patronus-stage-border)",
              background: `radial-gradient(circle at ${tilt.px.toFixed(1)}% ${tilt.py.toFixed(1)}%, color-mix(in srgb, ${tMeta.color} 22%, transparent), transparent 76%)`,
            }}
            className="relative h-[84px] w-[100px] shrink-0 rounded-xl border"
          >
            <img
              src={`/icons/transport/${pin.transportType}.png`}
              alt={t.transport[pin.transportType].shortLabel}
              className="pointer-events-none absolute inset-0 m-auto h-[68px] w-[88px] object-contain"
              style={{
                transform: `translate3d(${((tilt.px - 50) * 0.14).toFixed(2)}px, ${((tilt.py - 50) * 0.14).toFixed(2)}px, 26px)`,
                transition: tilt.active
                  ? "none"
                  : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
                filter: `drop-shadow(0 10px 14px rgba(10, 20, 36, 0.48)) drop-shadow(0 0 10px color-mix(in srgb, ${tMeta.color} 34%, transparent))`,
              }}
            />
          </div>

          {/* Typography layer */}
          <div
            className="min-w-0 flex-1"
            style={{
              transform: "translateZ(12px)",
              transformStyle: "preserve-3d",
            }}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span
                style={{
                  backgroundImage: `linear-gradient(90deg, ${tMeta.color}, var(--anbessa-amber))`,
                }}
                className="truncate bg-clip-text text-[15px] font-black tracking-wide text-transparent"
              >
                {t.transport[pin.transportType].shortLabel}
              </span>
              {dist && (
                <span
                  style={{ color: tMeta.color }}
                  className="tabular-nums shrink-0 text-[11.5px] font-extrabold"
                >
                  {dist}
                </span>
              )}
            </div>

            {alertMeta && pin.alertType && (
              <p
                style={{ color: alertMeta.color }}
                className="mt-0.5 text-[11px] font-extrabold"
              >
                {t.alerts[pin.alertType].label}
              </p>
            )}

            <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)] tabular-nums">
              {t.confirmedAgo(
                formatPinTimestamp(pin.lastConfirmedAt, lang, useEthCalendar)
              )}
              {` | @${pin.authorUsername}`}
              {pin.queueStatus && (
                <>
                  {" | "}
                  <span
                    style={{
                      color: QUEUE_STATUS_META[pin.queueStatus].color,
                    }}
                    className="font-bold"
                  >
                    {t.queueStatuses[pin.queueStatus]}
                  </span>
                </>
              )}
            </p>

            <p className="mt-1 truncate text-sm font-extrabold tracking-tight text-[var(--text-primary)]">
              {pin.fromPlace} → {pin.toPlace}
            </p>

            <div className="mt-1 flex items-center gap-2.5">
              {fare && (
                <span className="tabular-nums shrink-0 bg-gradient-to-r from-[#2563EB] to-[#64748B] bg-clip-text text-[12.5px] font-black text-transparent">
                  {fare}
                </span>
              )}
              <span className="truncate text-[11.5px] text-[var(--text-secondary)]">
                {pin.landmark}
              </span>
            </div>
          </div>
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
          <div className="p-4">
            {/* Mobile back button + Share / Copy Link / Share in Chat buttons */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onSelectPin(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--minibus-cobalt)] md:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t.backToList}
              </button>
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopyPinLink(selectedPin)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Link2 className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span>{t.copyLinkBtn}</span>
                </button>
                {onShareInChat && (
                  <button
                    type="button"
                    onClick={() => onShareInChat(selectedPin)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#3B82F6]/35 bg-[#3B82F6]/10 px-2 py-1 text-xs font-semibold text-[#2563EB] hover:bg-[#3B82F6]/20"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>{t.shareInChatBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSharePin(selectedPin)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Share2 className="h-3.5 w-3.5 text-[var(--minibus-cobalt)]" />
                  <span>{t.shareSpot}</span>
                </button>
              </div>
            </div>

            {/* Badges row */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold"
                style={{
                  color: TRANSPORT_META[selectedPin.transportType].color,
                  backgroundColor: `color-mix(in srgb, ${TRANSPORT_META[selectedPin.transportType].color} 10%, transparent)`,
                  borderColor: `color-mix(in srgb, ${TRANSPORT_META[selectedPin.transportType].color} 25%, transparent)`,
                }}
              >
                {t.transport[selectedPin.transportType].label}
              </span>

              {selectedPin.kind === "live_alert" && selectedPin.alertType && (
                <span
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold"
                  style={{
                    color: LIVE_ALERT_META[selectedPin.alertType].color,
                    backgroundColor: `color-mix(in srgb, ${LIVE_ALERT_META[selectedPin.alertType].color} 10%, transparent)`,
                    borderColor: `color-mix(in srgb, ${LIVE_ALERT_META[selectedPin.alertType].color} 28%, transparent)`,
                  }}
                >
                  <AlertTriangle className="h-3 w-3" />
                  {t.alerts[selectedPin.alertType].label}
                </span>
              )}

              {selectedPin.wellLitNight && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--confirm-pine)]/30 bg-[var(--confirm-pine)]/10 px-2 py-0.5 text-xs font-medium text-[var(--confirm-pine)]">
                  <Moon className="h-3 w-3" />
                  {t.wellLitNight}
                </span>
              )}

              {(() => {
                const eth = toEthiopianDateTime(selectedPin.lastConfirmedAt);
                return (
                  <span className="tabular-nums inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    <Clock className="h-3 w-3 text-[var(--text-muted)]" />
                    {lang === "am"
                      ? `${eth.formattedAm} ${eth.timeAm}`
                      : `${eth.formattedEn} ${eth.timeEn}`}
                  </span>
                );
              })()}
            </div>

            {/* Visual Transit Route Connector */}
            <RouteConnector
              variant="detail"
              fromPlace={selectedPin.fromPlace}
              toPlace={selectedPin.toPlace}
              modeColor={TRANSPORT_META[selectedPin.transportType].color}
              modeLabel={t.transport[selectedPin.transportType].label}
              fareText={formatFareEtb(
                selectedPin.fareMinEtb,
                selectedPin.fareMaxEtb
              )}
            />

            {/* Landmark */}
            <div className="mt-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 text-sm text-[var(--text-primary)]">
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#3B82F6]" />
                <span>{selectedPin.landmark}</span>
              </div>
            </div>

            {/* Key metrics: Fare, Distance, Confirmed time */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  {t.fareLabel}
                </div>
                <div className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--anbessa-amber)]">
                  {formatFareEtb(
                    selectedPin.fareMinEtb,
                    selectedPin.fareMaxEtb
                  ) ?? t.fareNotSet}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  {t.distanceLabel}
                </div>
                <div className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                  {formatDistance(selectedPin.distanceMeters) ?? t.onMapLabel}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  {t.confirmedLabel}
                </div>
                <div className="tabular-nums mt-0.5 text-xs font-semibold text-[var(--confirm-pine)]">
                  {formatPinTimestamp(
                    selectedPin.lastConfirmedAt,
                    lang,
                    useEthCalendar
                  )}
                </div>
              </div>
            </div>

            {/* Corridor Fare Estimate & Surge Watch */}
            {fareEstimate && fareEstimate.sampleCount > 0 && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs">
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {t.corridorFare}:{" "}
                  </span>
                  <span className="tabular-nums bg-gradient-to-r from-[#2563EB] to-[#64748B] bg-clip-text font-black text-transparent">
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
                  <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--signal-crimson)]/40 bg-[var(--signal-crimson)]/10 px-1.5 py-0.5 text-[10px] font-bold text-[var(--signal-crimson)]">
                    <TrendingUp className="h-3 w-3" />
                    {t.surgeWatch}
                  </span>
                )}
              </div>
            )}

            {/* Live Queue Status & Quick-Update Meter */}
            <div className="mt-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5">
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
                      className="font-bold"
                    >
                      {t.queueStatuses[selectedPin.queueStatus]}
                    </span>
                  )}
                  {selectedPin.queueUpdatedAt && (
                    <>
                      <span className="text-[var(--border-hairline)]">|</span>
                      <span className="text-[var(--text-muted)]">
                        {formatPinTimestamp(
                          selectedPin.queueUpdatedAt,
                          lang,
                          useEthCalendar
                        )}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1">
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
                        borderColor: active ? color : "var(--border-hairline)",
                        backgroundColor: active ? color : "var(--bg-surface)",
                        color: active ? "#FFFFFF" : color,
                      }}
                      className="rounded-md border px-1.5 py-1 text-[10.5px] font-semibold transition-colors disabled:opacity-50"
                    >
                      {t.queueStatuses[qs]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Real Fare Check (Fair / Overpriced) */}
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2">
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
                  className="tabular-nums rounded-md border border-[var(--confirm-pine)]/35 bg-[var(--confirm-pine)]/10 px-2 py-1 text-[11px] font-semibold text-[var(--confirm-pine)] hover:bg-[var(--confirm-pine)]/20 disabled:opacity-50"
                >
                  {t.fairLabel} ({selectedPin.fairCount ?? 0})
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
                  className="tabular-nums rounded-md border border-[var(--signal-crimson)]/35 bg-[var(--signal-crimson)]/10 px-2 py-1 text-[11px] font-semibold text-[var(--signal-crimson)] hover:bg-[var(--signal-crimson)]/20 disabled:opacity-50"
                >
                  {t.overpricedLabel} ({selectedPin.overpricedCount ?? 0})
                </button>
              </div>
            </div>

            {/* Time windows */}
            {selectedPin.timeWindows.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>{t.activeLabel}</span>
                {selectedPin.timeWindows.map((tw) => (
                  <span
                    key={tw}
                    className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-1.5 py-0.5 capitalize text-[var(--text-primary)]"
                  >
                    {tw.replace("_", " ")}
                  </span>
                ))}
              </div>
            )}

            {/* Reactions: Like / Dislike / Still Here */}
            <div className="mt-4">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={
                    reactingType !== null ||
                    currentUsername === selectedPin.authorUsername
                  }
                  onClick={() => handleReact(selectedPin.id, "like")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    selectedPin.myReaction === "like"
                      ? "border-[var(--minibus-cobalt)] bg-[var(--minibus-cobalt)] text-white"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  <span className="tabular-nums">
                    {t.like} ({selectedPin.likesCount})
                  </span>
                </button>

                <button
                  type="button"
                  disabled={
                    reactingType !== null ||
                    currentUsername === selectedPin.authorUsername
                  }
                  onClick={() => handleReact(selectedPin.id, "dislike")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    selectedPin.myReaction === "dislike"
                      ? "border-[var(--signal-crimson)] bg-[var(--signal-crimson)] text-white"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                  <span className="tabular-nums">
                    {t.wrong} ({selectedPin.dislikesCount})
                  </span>
                </button>

                <button
                  type="button"
                  disabled={
                    reactingType !== null ||
                    currentUsername === selectedPin.authorUsername
                  }
                  onClick={() => handleReact(selectedPin.id, "still_here")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    selectedPin.myReaction === "still_here"
                      ? "border-[var(--confirm-pine)] bg-[var(--confirm-pine)] text-white"
                      : "border-[var(--confirm-pine)]/40 bg-[var(--confirm-pine)]/10 text-[var(--confirm-pine)] hover:bg-[var(--confirm-pine)]/20"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{t.stillHere}</span>
                </button>
              </div>
              {currentUsername === selectedPin.authorUsername && (
                <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                  {t.ownSpotNote}
                </p>
              )}
            </div>

            {/* Author & Follow actions */}
            <div className="mt-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onInspectUser?.(selectedPin.authorUsername)}
                    className="shrink-0 rounded-full"
                    aria-label={`@${selectedPin.authorUsername}`}
                  >
                    <UserAvatar username={selectedPin.authorUsername} size={34} />
                  </button>
                  <div>
                    <button
                      type="button"
                      onClick={() => onInspectUser?.(selectedPin.authorUsername)}
                      className="text-left text-sm font-semibold text-[var(--text-primary)] underline decoration-[var(--border-hairline)] underline-offset-2 hover:text-[var(--minibus-cobalt)]"
                    >
                      @{selectedPin.authorUsername}
                    </button>
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className="font-semibold"
                        style={{ color: getTierColor(selectedPin.authorTier) }}
                      >
                        {t.tiers[selectedPin.authorTier] ?? selectedPin.authorTier}
                      </span>
                      <span className="tabular-nums text-[var(--text-muted)]">
                        {t.trustLabel(selectedPin.authorTrustScore)}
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
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      followedUsers.has(
                        selectedPin.authorUsername.trim().toLowerCase()
                      )
                        ? "border-[var(--border-active)] bg-[var(--bg-active)] text-[var(--text-on-active)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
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

              <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-3">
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
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    followedRoutes.has(
                      toRouteFollowKey(
                        selectedPin.fromPlace,
                        selectedPin.toPlace
                      )
                    )
                      ? "border-[var(--minibus-cobalt)] bg-[var(--minibus-cobalt)] text-white"
                      : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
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
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--anbessa-amber)]/40 bg-[var(--anbessa-amber)]/10 px-3 py-1.5 text-xs font-semibold text-[var(--anbessa-amber)] hover:bg-[var(--anbessa-amber)]/20"
                >
                  <BellPlus className="h-3.5 w-3.5" />
                  {t.postLiveAlert}
                </button>
              </div>

              {/* Author Edit / Delete OR Other User Request Update */}
              <div className="mt-2.5 border-t border-[var(--border-hairline)] pt-2.5">
                {currentUsername === selectedPin.authorUsername ? (
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onUpdatePin && (
                        <button
                          type="button"
                          onClick={() => setEditingPin((v) => !v)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                        >
                          <Pencil className="h-3.5 w-3.5 text-[var(--minibus-cobalt)]" />
                          {lang === "am" ? "አርትዕ" : "Edit pin"}
                        </button>
                      )}
                      {onDeletePin && !confirmDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-semibold text-red-500 hover:bg-red-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {lang === "am" ? "ሰርዝ" : "Delete"}
                        </button>
                      )}
                      {onDeletePin && confirmDelete && (
                        <div className="flex items-center gap-1.5">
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
                            className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
                          >
                            {lang === "am" ? "እርግጠኛ ነኝ፣ ሰርዝ" : "Confirm delete"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="rounded-lg border border-[var(--border-hairline)] px-2 py-1 text-xs text-[var(--text-muted)]"
                          >
                            {t.cancel}
                          </button>
                        </div>
                      )}
                    </div>

                    {editingPin && onUpdatePin && (
                      <form
                        className="mt-2.5 space-y-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5"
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
                            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-xs text-[var(--text-primary)]"
                          />
                          <input
                            type="text"
                            value={editTo}
                            onChange={(e) => setEditTo(e.target.value)}
                            placeholder={lang === "am" ? "መድረሻ" : "To"}
                            required
                            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-xs text-[var(--text-primary)]"
                          />
                        </div>
                        <input
                          type="text"
                          value={editLandmark}
                          onChange={(e) => setEditLandmark(e.target.value)}
                          placeholder={lang === "am" ? "ምልክት / ማቆሚያ" : "Landmark"}
                          className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-xs text-[var(--text-primary)]"
                        />
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="number"
                            value={editFareMin}
                            onChange={(e) => setEditFareMin(e.target.value)}
                            placeholder="Min ETB"
                            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-xs text-[var(--text-primary)]"
                          />
                          <input
                            type="number"
                            value={editFareMax}
                            onChange={(e) => setEditFareMax(e.target.value)}
                            placeholder="Max ETB"
                            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-xs text-[var(--text-primary)]"
                          />
                          <input
                            type="text"
                            value={editLastTaxi}
                            onChange={(e) => setEditLastTaxi(e.target.value)}
                            placeholder="21:30"
                            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-xs text-[var(--text-primary)]"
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
                            className="rounded border border-[var(--border-hairline)] px-2.5 py-1 text-xs text-[var(--text-muted)]"
                          >
                            {t.cancel}
                          </button>
                          <button
                            type="submit"
                            disabled={editBusy}
                            className="rounded bg-[var(--minibus-cobalt)] px-3 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-60"
                          >
                            {editBusy ? "..." : lang === "am" ? "አስቀምጥ" : "Save"}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ) : (
                  onRequestUpdate && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowRequestForm((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-[var(--minibus-cobalt)]" />
                        {lang === "am" ? "ማሻሻያ ጠይቅ" : "Request update"}
                      </button>

                      {showRequestForm && (
                        <form
                          className="mt-2 space-y-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5"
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
                            className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowRequestForm(false)}
                              className="rounded border border-[var(--border-hairline)] px-2.5 py-1 text-xs text-[var(--text-muted)]"
                            >
                              {t.cancel}
                            </button>
                            <button
                              type="submit"
                              disabled={
                                requestBusy || requestNote.trim().length < 3
                              }
                              className="rounded bg-[var(--minibus-cobalt)] px-3 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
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
                  )
                )}
              </div>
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
                    <div className="no-scrollbar mt-1.5 flex items-center gap-1.5 overflow-x-auto">
                      {commutes.map((c) => (
                        <div
                          key={c.id}
                          className="inline-flex shrink-0 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[11px]"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onApplyCommute?.(c.fromPlace, c.toPlace)
                            }
                            className="px-2 py-1 font-semibold text-[var(--text-primary)] hover:text-[#2563EB]"
                          >
                            <span className="text-[#2563EB]">{c.label}:</span>{" "}
                            {c.fromPlace} → {c.toPlace}
                          </button>
                          {onDeleteCommute && (
                            <button
                              type="button"
                              aria-label={`Delete ${c.label}`}
                              onClick={() => onDeleteCommute(c.id)}
                              className="border-l border-[var(--border-hairline)] px-1.5 py-1 text-[var(--text-muted)] hover:text-[var(--signal-crimson)]"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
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
