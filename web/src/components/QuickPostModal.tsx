"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Ban,
  Building2,
  Car,
  Check,
  Clock,
  Coins,
  Crosshair,
  Footprints,
  MapPin,
  Moon,
  Plus,
  Users,
  X,
  Zap,
} from "lucide-react";
import type {
  AppLang,
  CityDTO,
  FareEstimateDTO,
  LiveAlertType,
  PinDTO,
  PinKind,
  QueueStatus,
  TransportType,
} from "@/lib/types";
import { fetchFareEstimate, type CreatePinPayload } from "@/lib/api";
import { findNearestCity } from "@/lib/cities";
import { getStrings } from "@/lib/i18n";
import {
  formatFareEtb,
  LIVE_ALERT_META,
  QUEUE_STATUS_META,
  QUEUE_STATUS_ORDER,
} from "@/lib/ui-helpers";
import { PlaceAutocompleteInput } from "./PlaceAutocompleteInput";

interface QuickPostModalProps {
  open: boolean;
  initialCoords: [number, number]; // [lat, lng]
  activeCity: CityDTO;
  lang: AppLang;
  prefillPin?: PinDTO | null;
  onClose: () => void;
  onRequestMapPick: () => void;
  onSubmit: (payload: CreatePinPayload | CreatePinPayload[]) => Promise<void>;
}

const TRANSPORT_OPTIONS: TransportType[] = [
  "minibus",
  "anbessa_bus",
  "sheger_bus",
  "intercity_bus",
  "bajaj",
  "lada",
  "light_rail",
  "ride",
  "feres",
  "yango",
  "ride_spot",
];

const ALERT_OPTIONS: LiveAlertType[] = [
  "long_queue",
  "no_taxis",
  "fast_moving",
  "roadblock_detour",
  "fare_surge",
];

export function QuickPostModal({
  open,
  initialCoords,
  activeCity,
  lang,
  prefillPin,
  onClose,
  onRequestMapPick,
  onSubmit,
}: QuickPostModalProps) {
  const t = getStrings(lang);

  const [kind, setKind] = useState<PinKind>("permanent");
  const [alertType, setAlertType] = useState<LiveAlertType>("long_queue");
  const [lat, setLat] = useState<number>(initialCoords[0]);
  const [lng, setLng] = useState<number>(initialCoords[1]);
  const [fromPlace, setFromPlace] = useState("");
  const [viaStops, setViaStops] = useState<string[]>([]);
  const [toPlace, setToPlace] = useState("");
  const [landmark, setLandmark] = useState("");
  const [transportType, setTransportType] = useState<TransportType>("minibus");
  const [fareMin, setFareMin] = useState("");
  const [fareMax, setFareMax] = useState("");
  const [wellLitNight, setWellLitNight] = useState(false);
  const [queueStatus, setQueueStatus] = useState<QueueStatus>("moving");
  const [fareEstimate, setFareEstimate] = useState<FareEstimateDTO | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const initialLat = initialCoords[0];
  const initialLng = initialCoords[1];

  useEffect(() => {
    setLat(initialLat);
    setLng(initialLng);
  }, [initialLat, initialLng]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setGpsStatus(null);
    if (prefillPin) {
      setKind("live_alert");
      setFromPlace(prefillPin.fromPlace);
      setToPlace(prefillPin.toPlace);
      setLandmark(prefillPin.landmark);
      setTransportType(prefillPin.transportType);
      setLat(prefillPin.location.coordinates[1]);
      setLng(prefillPin.location.coordinates[0]);
      setFareMin(
        prefillPin.fareMinEtb != null ? String(prefillPin.fareMinEtb) : ""
      );
      setFareMax(
        prefillPin.fareMaxEtb != null ? String(prefillPin.fareMaxEtb) : ""
      );
      setWellLitNight(prefillPin.wellLitNight);
      if (prefillPin.queueStatus) setQueueStatus(prefillPin.queueStatus);
    } else {
      setQueueStatus("moving");
    }
  }, [open, prefillPin]);

  const detectedCity = useMemo(() => findNearestCity(lat, lng), [lat, lng]);

  useEffect(() => {
    if (!open || !fromPlace.trim() || !toPlace.trim()) {
      setFareEstimate(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchFareEstimate(
        detectedCity.slug,
        fromPlace.trim(),
        toPlace.trim(),
        transportType
      )
        .then((res) => {
          if (!cancelled) setFareEstimate(res);
        })
        .catch(() => {
          if (!cancelled) setFareEstimate(null);
        });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, detectedCity.slug, fromPlace, toPlace, transportType]);

  if (!open) return null;

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus(t.gpsUnavailable);
      return;
    }
    setGpsStatus(t.locatingGps);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatus(t.gpsLocked);
      },
      () => {
        setGpsStatus(t.gpsDenied);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fromPlace.trim() || !toPlace.trim()) {
      setError(t.errMissingFromTo);
      return;
    }
    if (!landmark.trim()) {
      setError(t.errMissingLandmark);
      return;
    }

    const showTransportFields =
      kind === "permanent" || alertType !== "roadblock_detour";
    const showFareFields =
      kind === "permanent" || alertType === "fare_surge";

    const parsedMin =
      showFareFields && fareMin.trim() ? Number(fareMin) : null;
    const parsedMax =
      showFareFields && fareMax.trim() ? Number(fareMax) : parsedMin;

    const effectiveQueueStatus: QueueStatus | undefined =
      kind === "permanent"
        ? queueStatus
        : alertType === "no_taxis"
          ? "no_taxis"
          : alertType === "long_queue"
            ? "long_queue"
            : alertType === "fast_moving"
              ? "moving"
              : undefined;

    const cleanedVias = viaStops.map((v) => v.trim()).filter(Boolean);
    const orderedStops = [fromPlace.trim(), ...cleanedVias, toPlace.trim()];

    setSubmitting(true);
    try {
      const resolveStopLatLng = async (
        place: string,
        fallbackLat: number,
        fallbackLng: number
      ): Promise<[number, number]> => {
        const lower = place.toLowerCase();
        const hub = detectedCity.hubs.find(
          (h) =>
            h.name.toLowerCase() === lower ||
            h.nameAm.toLowerCase() === lower ||
            h.name.toLowerCase().includes(lower) ||
            lower.includes(h.name.toLowerCase())
        );
        if (hub) return [hub.lat, hub.lng];
        try {
          const r = await fetch(
            `/api/geocode?q=${encodeURIComponent(place)}&city=${encodeURIComponent(detectedCity.name)}`
          );
          if (r.ok) {
            const j = (await r.json()) as {
              results?: { lat: number; lng: number }[];
            };
            if (j.results && j.results.length > 0) {
              return [j.results[0].lat, j.results[0].lng];
            }
          }
        } catch {
          // Fallback to previous coordinates
        }
        return [fallbackLat, fallbackLng];
      };

      const payloads: CreatePinPayload[] = [];
      let currLat = lat;
      let currLng = lng;

      for (let i = 0; i < orderedStops.length - 1; i++) {
        const legFrom = orderedStops[i];
        const legTo = orderedStops[i + 1];
        if (i > 0) {
          const [nextLat, nextLng] = await resolveStopLatLng(
            legFrom,
            currLat,
            currLng
          );
          currLat = nextLat;
          currLng = nextLng;
        }
        payloads.push({
          kind,
          citySlug: detectedCity.slug,
          parentPinId: i === 0 ? prefillPin?.id ?? null : null,
          lat: currLat,
          lng: currLng,
          fromPlace: legFrom,
          toPlace: legTo,
          landmark: landmark.trim(),
          transportType: showTransportFields ? transportType : "minibus",
          fareMinEtb:
            parsedMin !== null && !Number.isNaN(parsedMin) ? parsedMin : null,
          fareMaxEtb:
            parsedMax !== null && !Number.isNaN(parsedMax) ? parsedMax : null,
          timeWindows: ["morning", "daytime", "evening"],
          wellLitNight: kind === "permanent" ? wellLitNight : false,
          alertType: kind === "live_alert" ? alertType : null,
          queueStatus: effectiveQueueStatus,
          clientRequestId:
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `${Date.now()}-${i}-${Math.random()}`,
        });
      }

      await onSubmit(payloads.length === 1 ? payloads[0] : payloads);
      setFromPlace("");
      setViaStops([]);
      setToPlace("");
      setLandmark("");
      setFareMin("");
      setFareMax("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errPostFailed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.quickPostTitle}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-4"
    >
      <div className="no-scrollbar max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] md:max-w-lg md:rounded-3xl">
        {/* Top bar: Back pill + City/Coords pill */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-4 py-3 backdrop-blur">
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === "am" ? "ተመለስ" : "Back"}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{lang === "am" ? "ተመለስ" : "Back"}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <span className="tabular-nums inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]">
              <MapPin className="h-3 w-3 text-[var(--minibus-cobalt)]" />
              {lang === "am" ? detectedCity.nameAm : detectedCity.name} ·{" "}
              {lat.toFixed(3)}, {lng.toFixed(3)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4">
          {/* Header Row: Pin Icon Tile + Title & Subtitle */}
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--minibus-cobalt)]/30 bg-[var(--minibus-cobalt)]/12 text-[var(--minibus-cobalt)]">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold leading-tight text-[var(--text-primary)]">
                {t.quickPostTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {lang === "am"
                  ? "ሌሎች ትራንስፖርት የት እንደሚያገኙ ያሳውቁ"
                  : "Let others know where you find transportation"}
              </p>
            </div>
          </div>

          {/* Segmented Pill Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
            <button
              type="button"
              onClick={() => setKind("permanent")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition-all ${
                kind === "permanent"
                  ? "bg-[var(--minibus-cobalt)] text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              <span>{t.standingSpot}</span>
            </button>
            <button
              type="button"
              onClick={() => setKind("live_alert")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition-all ${
                kind === "live_alert"
                  ? "bg-[var(--anbessa-amber)] text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              <span>{t.liveAlert90m}</span>
            </button>
          </div>

          {/* Live alert preset chips */}
          {kind === "live_alert" && (
            <div className="flex flex-wrap gap-1.5">
              {ALERT_OPTIONS.map((opt) => {
                const meta = LIVE_ALERT_META[opt];
                const active = alertType === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setAlertType(opt)}
                    className="rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: active ? meta.color : "var(--bg-card)",
                      color: active ? "#FFFFFF" : meta.color,
                      borderColor: active ? meta.color : "var(--border-hairline)",
                    }}
                  >
                    {t.alerts[opt].label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Location tools + quick hubs */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--confirm-pine)]">
                {t.detectedLocation}:{" "}
                {lang === "am" ? detectedCity.nameAm : detectedCity.name}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUseGps}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Crosshair className="h-3 w-3" />
                  {t.useGps}
                </button>
                <button
                  type="button"
                  onClick={onRequestMapPick}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--minibus-cobalt)]/40 bg-[var(--minibus-cobalt)]/10 px-2.5 py-1 text-[11px] font-semibold text-[var(--minibus-cobalt)] hover:bg-[var(--minibus-cobalt)]/20"
                >
                  <MapPin className="h-3 w-3" />
                  {t.pickOnMap}
                </button>
              </div>
            </div>
            {gpsStatus && (
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                {gpsStatus}
              </p>
            )}
            <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
              {activeCity.hubs.map((hub) => {
                const label = lang === "am" ? hub.nameAm : hub.name;
                return (
                  <button
                    key={hub.name}
                    type="button"
                    onClick={() => {
                      setLat(hub.lat);
                      setLng(hub.lng);
                      if (!fromPlace) setFromPlace(label);
                    }}
                    className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--minibus-cobalt)]"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2-Column From / To Rounded Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 focus-within:border-[var(--minibus-cobalt)]">
              <label className="block text-[11px] font-semibold text-[var(--text-muted)]">
                {t.fromLabel}
              </label>
              <PlaceAutocompleteInput
                value={fromPlace}
                onChange={setFromPlace}
                onSelectResult={(r) => {
                  setLat(r.lat);
                  setLng(r.lng);
                }}
                activeCity={detectedCity}
                lang={lang}
                wrapperClassName="relative mt-0.5"
                placeholder={
                  activeCity.hubs[0]
                    ? lang === "am"
                      ? activeCity.hubs[0].nameAm
                      : activeCity.hubs[0].name
                    : "Piassa"
                }
                className="w-full bg-transparent text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 focus-within:border-[var(--minibus-cobalt)]">
              <label className="block text-[11px] font-semibold text-[var(--text-muted)]">
                {t.toLabel}
              </label>
              <PlaceAutocompleteInput
                value={toPlace}
                onChange={setToPlace}
                activeCity={detectedCity}
                lang={lang}
                wrapperClassName="relative mt-0.5"
                placeholder={
                  activeCity.hubs[1]
                    ? lang === "am"
                      ? activeCity.hubs[1].nameAm
                      : activeCity.hubs[1].name
                    : "Mexico"
                }
                className="w-full bg-transparent text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>
          </div>

          {/* Optional intermediate stops (via) for >2 route legs */}
          <div className="space-y-2">
            {viaStops.map((via, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <PlaceAutocompleteInput
                  value={via}
                  onChange={(val) =>
                    setViaStops((curr) =>
                      curr.map((v, i) => (i === idx ? val : v))
                    )
                  }
                  activeCity={detectedCity}
                  lang={lang}
                  wrapperClassName="relative min-w-0 flex-1"
                  placeholder={
                    lang === "am"
                      ? `መሸጋገሪያ ${idx + 1} (ለምሳሌ ቦሌ)`
                      : `Via stop ${idx + 1} (e.g. Bole)`
                  }
                  className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setViaStops((curr) => curr.filter((_, i) => i !== idx))
                  }
                  aria-label="Remove stop"
                  className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2 text-[var(--text-muted)] hover:text-[var(--signal-crimson)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {viaStops.length < 3 && (
              <button
                type="button"
                onClick={() => setViaStops((curr) => [...curr, ""])}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {lang === "am"
                    ? "መሸጋገሪያ ቦታ ጨምር (አማራጭ)"
                    : "Add transfer stop (optional)"}
                </span>
              </button>
            )}
          </div>

          {/* Landmark hint full-width rounded card */}
          <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5 focus-within:border-[var(--minibus-cobalt)]">
            <Building2 className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <input
              type="text"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              placeholder={t.landmarkPlaceholder}
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>

          {/* Horizontal Vehicle Type Selector Pills */}
          {(kind === "permanent" || alertType !== "roadblock_detour") && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {TRANSPORT_OPTIONS.map((opt) => {
                const active = transportType === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setTransportType(opt)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold transition-all ${
                      active
                        ? "border-[var(--minibus-cobalt)] bg-[var(--minibus-cobalt)]/12 text-[var(--minibus-cobalt)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <img
                      src={`/icons/transport/${opt}.png`}
                      alt=""
                      className="h-5 w-7 object-contain"
                    />
                    <span>{t.transport[opt].label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 2-Column Min / Max Fare Rounded Cards */}
          {(kind === "permanent" || alertType === "fare_surge") && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 focus-within:border-[var(--minibus-cobalt)]">
                  <Coins className="h-4 w-4 shrink-0 text-[var(--anbessa-amber)]" />
                  <div className="min-w-0 flex-1">
                    <label className="block text-[10.5px] font-semibold text-[var(--text-muted)]">
                      {t.minFareEtb}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={fareMin}
                      onChange={(e) => setFareMin(e.target.value)}
                      placeholder="10"
                      className="tabular-nums w-full bg-transparent text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 focus-within:border-[var(--minibus-cobalt)]">
                  <Coins className="h-4 w-4 shrink-0 text-[var(--anbessa-amber)]" />
                  <div className="min-w-0 flex-1">
                    <label className="block text-[10.5px] font-semibold text-[var(--text-muted)]">
                      {t.maxFareEtb}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={fareMax}
                      onChange={(e) => setFareMax(e.target.value)}
                      placeholder="50"
                      className="tabular-nums w-full bg-transparent text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
              {fareEstimate && fareEstimate.sampleCount > 0 && (
                <p className="tabular-nums text-[11px] font-medium text-[var(--text-secondary)]">
                  {t.communityMedianLabel}:{" "}
                  <span className="font-bold text-[var(--minibus-cobalt)]">
                    {formatFareEtb(
                      fareEstimate.medianMinEtb ?? fareEstimate.typicalMinEtb,
                      fareEstimate.medianMaxEtb ?? fareEstimate.typicalMaxEtb
                    ) ?? `${fareEstimate.avgFareEtb ?? "-"} ETB`}
                  </span>{" "}
                  ({t.samplesLabel(fareEstimate.sampleCount)})
                </p>
              )}
            </div>
          )}

          {/* 2x2 Queue Status Grid & Well-lit night */}
          {kind === "permanent" && (
            <>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                  <Users className="h-3.5 w-3.5 text-[var(--minibus-cobalt)]" />
                  <span>{t.queueLabel}</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {QUEUE_STATUS_ORDER.map((qs) => {
                    const active = queueStatus === qs;
                    const color = QUEUE_STATUS_META[qs].color;
                    const IconComp =
                      qs === "no_line"
                        ? Ban
                        : qs === "moving"
                          ? Footprints
                          : qs === "long_queue"
                            ? Clock
                            : Car;
                    return (
                      <button
                        key={qs}
                        type="button"
                        onClick={() => setQueueStatus(qs)}
                        style={{
                          borderColor: active ? color : "var(--border-hairline)",
                          backgroundColor: active
                            ? `color-mix(in srgb, ${color} 15%, transparent)`
                            : "var(--bg-card)",
                          color: active ? color : "var(--text-primary)",
                        }}
                        className="flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors"
                      >
                        <IconComp
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: active ? color : "var(--text-muted)" }}
                        />
                        <span className="truncate">{t.queueStatuses[qs]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-2.5">
                <span className="flex items-center gap-2.5">
                  <Moon className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>
                    <span className="block text-xs font-semibold text-[var(--text-primary)]">
                      {t.wellLitNight}
                    </span>
                    <span className="block text-[10.5px] text-[var(--text-muted)]">
                      {lang === "am"
                        ? "ለተሳፋሪዎች የበለጠ ደህንነቱ የተጠበቀ"
                        : "Safer for passengers"}
                    </span>
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={wellLitNight}
                  onChange={(e) => setWellLitNight(e.target.checked)}
                  className="h-4 w-4 accent-[var(--minibus-cobalt)]"
                />
              </label>
            </>
          )}

          {error && (
            <p className="rounded-2xl border border-[var(--signal-crimson)]/30 bg-[var(--signal-crimson)]/10 px-3 py-2 text-xs font-medium text-[var(--signal-crimson)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50 ${
              kind === "live_alert"
                ? "bg-[var(--anbessa-amber)]"
                : "bg-[var(--minibus-cobalt)]"
            }`}
          >
            <MapPin className="h-4 w-4" />
            <span>
              {submitting
                ? t.postingSpot
                : kind === "live_alert"
                  ? t.publishLiveAlert
                  : t.publishBoardingSpot}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
