"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Crosshair,
  MapPin,
  Moon,
  Plus,
  X,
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
      <div className="no-scrollbar max-h-[92dvh] w-full overflow-y-auto rounded-t-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] md:max-w-lg md:rounded-xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            {t.quickPostTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === "am" ? "ተመለስ" : "Back"}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{lang === "am" ? "ተመለስ" : "Back"}</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4">
          {/* Kind switch */}
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1">
            <button
              type="button"
              onClick={() => setKind("permanent")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                kind === "permanent"
                  ? "bg-[var(--bg-active)] text-[var(--text-on-active)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.standingSpot}
            </button>
            <button
              type="button"
              onClick={() => setKind("live_alert")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                kind === "live_alert"
                  ? "bg-[var(--anbessa-amber)] text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.liveAlert90m}
            </button>
          </div>

          {/* Live alert preset chips */}
          {kind === "live_alert" && (
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                {t.alertStatus}
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {ALERT_OPTIONS.map((opt) => {
                  const meta = LIVE_ALERT_META[opt];
                  const active = alertType === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAlertType(opt)}
                      className="rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors"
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
            </div>
          )}

          {/* Location confirmation & picker */}
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-[var(--confirm-pine)]">
                  {t.detectedLocation}:{" "}
                  {lang === "am" ? detectedCity.nameAm : detectedCity.name}
                </div>
                <div className="tabular-nums text-xs font-medium text-[var(--text-muted)]">
                  {lat.toFixed(4)}, {lng.toFixed(4)}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUseGps}
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Crosshair className="h-3 w-3" />
                  {t.useGps}
                </button>
                <button
                  type="button"
                  onClick={onRequestMapPick}
                  className="inline-flex items-center gap-1 rounded border border-[var(--minibus-cobalt)] bg-[var(--minibus-cobalt)]/10 px-2 py-1 text-xs font-semibold text-[var(--minibus-cobalt)] hover:bg-[var(--minibus-cobalt)]/20"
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
                    className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--text-primary)]"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* From / To with city-scoped place autocomplete */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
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
                wrapperClassName="relative mt-1"
                placeholder={
                  activeCity.hubs[0]
                    ? lang === "am"
                      ? activeCity.hubs[0].nameAm
                      : activeCity.hubs[0].name
                    : "Megenagna"
                }
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                {t.toLabel}
              </label>
              <PlaceAutocompleteInput
                value={toPlace}
                onChange={setToPlace}
                activeCity={detectedCity}
                lang={lang}
                wrapperClassName="relative mt-1"
                placeholder={
                  activeCity.hubs[1]
                    ? lang === "am"
                      ? activeCity.hubs[1].nameAm
                      : activeCity.hubs[1].name
                    : "Bole"
                }
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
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
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setViaStops((curr) => curr.filter((_, i) => i !== idx))
                  }
                  aria-label="Remove stop"
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2 text-[var(--text-muted)] hover:text-[var(--signal-crimson)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {viaStops.length < 3 && (
              <button
                type="button"
                onClick={() => setViaStops((curr) => [...curr, ""])}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[#3B82F6]/50 bg-[#3B82F6]/5 px-2.5 py-1 text-xs font-semibold text-[#2563EB] hover:bg-[#3B82F6]/10"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {lang === "am"
                    ? "መሸጋገሪያ ቦታ ጨምር (>2 መስመር)"
                    : "Add transfer stop (>2 route)"}
                </span>
              </button>
            )}
          </div>

          {/* Landmark */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              {t.landmarkLabel}
            </label>
            <input
              type="text"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              placeholder={t.landmarkPlaceholder}
              className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
            />
          </div>

          {/* Transport type (hidden for roadblock/detour alerts) */}
          {(kind === "permanent" || alertType !== "roadblock_detour") && (
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                {t.transportTypeLabel}
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {TRANSPORT_OPTIONS.map((opt) => {
                  const active = transportType === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setTransportType(opt)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? "border-[var(--border-active)] bg-[var(--bg-active)] text-[var(--text-on-active)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      {t.transport[opt].label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Fare + Community Median (only for Standing spot or Fare surge alert) */}
          {(kind === "permanent" || alertType === "fare_surge") && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-primary)]">
                    {t.minFareEtb}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={fareMin}
                    onChange={(e) => setFareMin(e.target.value)}
                    placeholder="15"
                    className="tabular-nums mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-primary)]">
                    {t.maxFareEtb}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={fareMax}
                    onChange={(e) => setFareMax(e.target.value)}
                    placeholder="25"
                    className="tabular-nums mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
                  />
                </div>
              </div>
              {fareEstimate && fareEstimate.sampleCount > 0 && (
                <p className="tabular-nums text-[11px] font-medium text-[var(--text-secondary)]">
                  {t.communityMedianLabel}:{" "}
                  <span className="bg-gradient-to-r from-[#2563EB] to-[#64748B] bg-clip-text font-bold text-transparent">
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

          {/* Live Queue Status & Well-lit night (only for Standing spot; alerts derive queue from Alert status) */}
          {kind === "permanent" && (
            <>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  {t.queueLabel}
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {QUEUE_STATUS_ORDER.map((qs) => {
                    const active = queueStatus === qs;
                    const color = QUEUE_STATUS_META[qs].color;
                    return (
                      <button
                        key={qs}
                        type="button"
                        onClick={() => setQueueStatus(qs)}
                        style={{
                          borderColor: active ? color : "var(--border-hairline)",
                          backgroundColor: active ? color : "var(--bg-card)",
                          color: active ? "#FFFFFF" : color,
                        }}
                        className="rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors"
                      >
                        {t.queueStatuses[qs]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <Moon className="h-4 w-4 text-[var(--confirm-pine)]" />
                  {t.wellLitNight}
                </span>
                <input
                  type="checkbox"
                  checked={wellLitNight}
                  onChange={(e) => setWellLitNight(e.target.checked)}
                  className="h-4 w-4 accent-[var(--confirm-pine)]"
                />
              </label>
            </>
          )}

          {error && (
            <p className="rounded-lg border border-[var(--signal-crimson)]/30 bg-[var(--signal-crimson)]/10 px-3 py-2 text-xs font-medium text-[var(--signal-crimson)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[var(--minibus-cobalt)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {submitting
              ? t.postingSpot
              : kind === "live_alert"
                ? t.publishLiveAlert
                : t.publishBoardingSpot}
          </button>
        </form>
      </div>
    </div>
  );
}
