"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CloudRain,
  Crosshair,
  MapPin,
  Moon,
  Plus,
  Sun,
  Trash2,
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
  WeatherTag,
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

interface QuickPostModalProps {
  open: boolean;
  initialCoords: [number, number]; // [lat, lng]
  activeCity: CityDTO;
  lang: AppLang;
  prefillPin?: PinDTO | null;
  onClose: () => void;
  onRequestMapPick: () => void;
  onSubmit: (payload: CreatePinPayload) => Promise<void>;
}

const TRANSPORT_OPTIONS: TransportType[] = [
  "minibus",
  "anbessa_bus",
  "sheger_bus",
  "intercity_bus",
  "bajaj",
  "lada",
  "light_rail",
  "ride_spot",
];

const ALERT_OPTIONS: LiveAlertType[] = [
  "long_queue",
  "no_taxis",
  "fast_moving",
  "roadblock_detour",
  "fare_surge",
];

const WEATHER_OPTIONS: WeatherTag[] = ["normal", "night", "rain"];

async function compressSpotPhoto(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Invalid image"));
    image.src = dataUrl;
  });

  const maxDim = 720;
  let width = img.width;
  let height = img.height;
  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(img, 0, 0, width, height);

  let compressed = canvas.toDataURL("image/jpeg", 0.72);
  if (compressed.length > 195_000) {
    compressed = canvas.toDataURL("image/jpeg", 0.52);
  }
  return compressed;
}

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
  const [toPlace, setToPlace] = useState("");
  const [landmark, setLandmark] = useState("");
  const [transportType, setTransportType] = useState<TransportType>("minibus");
  const [fareMin, setFareMin] = useState("");
  const [fareMax, setFareMax] = useState("");
  const [wellLitNight, setWellLitNight] = useState(false);
  const [queueStatus, setQueueStatus] = useState<QueueStatus>("moving");
  const [weatherTag, setWeatherTag] = useState<WeatherTag>("normal");
  const [photoDataUrl, setPhotoDataUrl] = useState<string>("");
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [landmarkTags, setLandmarkTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState("");
  const [fareEstimate, setFareEstimate] = useState<FareEstimateDTO | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLat(initialCoords[0]);
    setLng(initialCoords[1]);
  }, [initialCoords]);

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
      if (prefillPin.weatherTag) setWeatherTag(prefillPin.weatherTag);
      setLandmarkTags(prefillPin.landmarkTags ?? []);
      setPhotoDataUrl("");
    } else {
      setQueueStatus("moving");
      setWeatherTag("normal");
      setLandmarkTags([]);
      setPhotoDataUrl("");
      setCustomTag("");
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

    const parsedMin = fareMin.trim() ? Number(fareMin) : null;
    const parsedMax = fareMax.trim() ? Number(fareMax) : parsedMin;

    setSubmitting(true);
    try {
      await onSubmit({
        kind,
        citySlug: detectedCity.slug,
        parentPinId: prefillPin?.id ?? null,
        lat,
        lng,
        fromPlace: fromPlace.trim(),
        toPlace: toPlace.trim(),
        landmark: landmark.trim(),
        transportType,
        fareMinEtb:
          parsedMin !== null && !Number.isNaN(parsedMin) ? parsedMin : null,
        fareMaxEtb:
          parsedMax !== null && !Number.isNaN(parsedMax) ? parsedMax : null,
        timeWindows: ["morning", "daytime", "evening"],
        wellLitNight,
        alertType: kind === "live_alert" ? alertType : null,
        queueStatus,
        weatherTag,
        ...(photoDataUrl ? { photoDataUrl } : {}),
        ...(landmarkTags.length > 0 ? { landmarkTags } : {}),
        clientRequestId:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random()}`,
      });
      setFromPlace("");
      setToPlace("");
      setLandmark("");
      setFareMin("");
      setFareMax("");
      setPhotoDataUrl("");
      setLandmarkTags([]);
      setCustomTag("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errPostFailed);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingPhoto(true);
    setError(null);
    try {
      const compressed = await compressSpotPhoto(file);
      setPhotoDataUrl(compressed);
    } catch {
      setError("Could not process photo.");
    } finally {
      setCompressingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const toggleLandmarkTag = (tag: string) => {
    setLandmarkTags((curr) => {
      if (curr.includes(tag)) return curr.filter((item) => item !== tag);
      if (curr.length >= 4) return curr;
      return [...curr, tag];
    });
  };

  const handleAddCustomTag = () => {
    const cleaned = customTag.trim();
    if (!cleaned || landmarkTags.length >= 4 || landmarkTags.includes(cleaned)) {
      return;
    }
    setLandmarkTags((curr) => [...curr, cleaned]);
    setCustomTag("");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.quickPostTitle}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-4"
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] md:max-w-lg md:rounded-xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            {t.quickPostTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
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
                  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingPhoto(true);
    setError(null);
    try {
      const compressed = await compressSpotPhoto(file);
      setPhotoDataUrl(compressed);
    } catch {
      setError("Could not process photo.");
    } finally {
      setCompressingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const toggleLandmarkTag = (tag: string) => {
    setLandmarkTags((curr) => {
      if (curr.includes(tag)) return curr.filter((item) => item !== tag);
      if (curr.length >= 4) return curr;
      return [...curr, tag];
    });
  };

  const handleAddCustomTag = () => {
    const cleaned = customTag.trim();
    if (!cleaned || landmarkTags.length >= 4 || landmarkTags.includes(cleaned)) {
      return;
    }
    setLandmarkTags((curr) => [...curr, cleaned]);
    setCustomTag("");
  };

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
                const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingPhoto(true);
    setError(null);
    try {
      const compressed = await compressSpotPhoto(file);
      setPhotoDataUrl(compressed);
    } catch {
      setError("Could not process photo.");
    } finally {
      setCompressingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const toggleLandmarkTag = (tag: string) => {
    setLandmarkTags((curr) => {
      if (curr.includes(tag)) return curr.filter((item) => item !== tag);
      if (curr.length >= 4) return curr;
      return [...curr, tag];
    });
  };

  const handleAddCustomTag = () => {
    const cleaned = customTag.trim();
    if (!cleaned || landmarkTags.length >= 4 || landmarkTags.includes(cleaned)) {
      return;
    }
    setLandmarkTags((curr) => [...curr, cleaned]);
    setCustomTag("");
  };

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

          {/* From / To */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                {t.fromLabel}
              </label>
              <input
                type="text"
                value={fromPlace}
                onChange={(e) => setFromPlace(e.target.value)}
                placeholder={
                  activeCity.hubs[0]
                    ? lang === "am"
                      ? activeCity.hubs[0].nameAm
                      : activeCity.hubs[0].name
                    : "Megenagna"
                }
                className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                {t.toLabel}
              </label>
              <input
                type="text"
                value={toPlace}
                onChange={(e) => setToPlace(e.target.value)}
                placeholder={
                  activeCity.hubs[1]
                    ? lang === "am"
                      ? activeCity.hubs[1].nameAm
                      : activeCity.hubs[1].name
                    : "Bole"
                }
                className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
              />
            </div>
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

          {/* Transport type */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              {t.transportTypeLabel}
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {TRANSPORT_OPTIONS.map((opt) => {
                const active = transportType === opt;
                const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingPhoto(true);
    setError(null);
    try {
      const compressed = await compressSpotPhoto(file);
      setPhotoDataUrl(compressed);
    } catch {
      setError("Could not process photo.");
    } finally {
      setCompressingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const toggleLandmarkTag = (tag: string) => {
    setLandmarkTags((curr) => {
      if (curr.includes(tag)) return curr.filter((item) => item !== tag);
      if (curr.length >= 4) return curr;
      return [...curr, tag];
    });
  };

  const handleAddCustomTag = () => {
    const cleaned = customTag.trim();
    if (!cleaned || landmarkTags.length >= 4 || landmarkTags.includes(cleaned)) {
      return;
    }
    setLandmarkTags((curr) => [...curr, cleaned]);
    setCustomTag("");
  };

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

          {/* Fare + Community Median + Well-lit toggle */}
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

          {/* Live Queue Status */}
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

          {/* Weather / Conditions */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              {t.weatherLabel}
            </label>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {WEATHER_OPTIONS.map((wt) => {
                const active = weatherTag === wt;
                return (
                  <button
                    key={wt}
                    type="button"
                    onClick={() => setWeatherTag(wt)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "border-[#2563EB] bg-[#2563EB] text-white"
                        : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    {wt === "normal" ? (
                      <Sun className="h-3.5 w-3.5" />
                    ) : wt === "night" ? (
                      <Moon className="h-3.5 w-3.5" />
                    ) : (
                      <CloudRain className="h-3.5 w-3.5" />
                    )}
                    <span>{t.weatherTags[wt]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Landmark Tags (up to 4) */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              {t.landmarkTagsLabel}
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {t.presetLandmarkTags.map((tag) => {
                const active = landmarkTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleLandmarkTag(tag)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? "border-[#2563EB] bg-[#2563EB] text-white"
                        : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
              {landmarkTags
                .filter((tag) => !t.presetLandmarkTags.includes(tag))
                .map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleLandmarkTag(tag)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#2563EB] bg-[#2563EB] px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    <span>{tag}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
            </div>
            {landmarkTags.length < 4 && (
              <div className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  value={customTag}
                  onChange={(e) => setCustomTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomTag();
                    }
                  }}
                  placeholder={t.customTagPlaceholder}
                  maxLength={28}
                  className="min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTag}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t.addTagLabel}
                </button>
              </div>
            )}
          </div>

          {/* Pickup Spot Photo */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              {t.photoLabel}
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
            />
            {photoDataUrl ? (
              <div className="mt-1.5 overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]">
                <img
                  src={photoDataUrl}
                  alt="Pickup spot preview"
                  className="max-h-40 w-full object-cover"
                />
                <div className="flex items-center justify-end border-t border-[var(--border-hairline)] px-3 py-1.5">
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl("")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--signal-crimson)] hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t.removePhotoLabel}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={compressingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="mt-1.5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[#2563EB] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                <Camera className="h-4 w-4 text-[#3B82F6]" />
                {compressingPhoto ? t.photoCompressing : t.addPhotoLabel}
              </button>
            )}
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
