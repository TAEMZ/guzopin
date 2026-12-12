"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Layers } from "lucide-react";
import type { AppLang, PinDTO, ThemeMode } from "@/lib/types";
import { getStrings } from "@/lib/i18n";
import {
  ADDIS_CENTER,
  formatFareEtb,
  getPinAccentColor,
  TRANSPORT_META,
} from "@/lib/ui-helpers";

type MapProvider = "gebeta" | "osm";
type GebetaSubLayer = "vector" | "satellite";

interface TransitMapProps {
  pins: PinDTO[];
  selectedPinId: string | null;
  center: [number, number]; // [lng, lat]
  zoom?: number;
  lang?: AppLang;
  theme?: ThemeMode;
  pickMode: boolean;
  pickedCoords: [number, number] | null;
  onSelectPin: (pin: PinDTO) => void;
  onMapPick: (lat: number, lng: number) => void;
  onCancelPick?: () => void;
  onCenterChange?: (lat: number, lng: number) => void;
}

const GEBETA_STYLE_URL = "/api/map/style";
const OPENFREEMAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

const OSM_RASTER_FALLBACK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [
    {
      id: "osm-tiles",
      type: "raster",
      source: "osm",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

const SATELLITE_RASTER_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    esriSatellite: {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "Tiles © Esri — Maxar, Earthstar Geographics",
    },
  },
  layers: [
    {
      id: "esri-satellite-tiles",
      type: "raster",
      source: "esriSatellite",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

function getPrimaryStyle(
  provider: MapProvider,
  gebetaSubLayer: GebetaSubLayer
): string | maplibregl.StyleSpecification {
  if (provider === "osm") return OPENFREEMAP_STYLE;
  if (gebetaSubLayer === "satellite") return SATELLITE_RASTER_STYLE;
  return GEBETA_STYLE_URL;
}

export function TransitMap({
  pins,
  selectedPinId,
  center,
  zoom = 12.6,
  lang = "en",
  theme = "light",
  pickMode,
  pickedCoords,
  onSelectPin,
  onMapPick,
  onCancelPick,
  onCenterChange,
}: TransitMapProps) {
  const t = getStrings(lang);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const pickMarkerRef = useRef<maplibregl.Marker | null>(null);
  const centerMarkerRef = useRef<maplibregl.Marker | null>(null);
  const fallbackStageRef = useRef<number>(0);

  const [mapProvider, setMapProvider] = useState<MapProvider>("gebeta");
  const [gebetaSubLayer, setGebetaSubLayer] = useState<GebetaSubLayer>("vector");
  const [mapUnavailable, setMapUnavailable] = useState(false);

  const mapProviderRef = useRef(mapProvider);
  mapProviderRef.current = mapProvider;
  const gebetaSubLayerRef = useRef(gebetaSubLayer);
  gebetaSubLayerRef.current = gebetaSubLayer;
  const prevStyleKeyRef = useRef<string>(`${mapProvider}:${gebetaSubLayer}`);

  const pickModeRef = useRef(pickMode);
  pickModeRef.current = pickMode;
  const onMapPickRef = useRef(onMapPick);
  onMapPickRef.current = onMapPick;
  const onSelectPinRef = useRef(onSelectPin);
  onSelectPinRef.current = onSelectPin;
  const onCenterChangeRef = useRef(onCenterChange);
  onCenterChangeRef.current = onCenterChange;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: getPrimaryStyle(mapProviderRef.current, gebetaSubLayerRef.current),
        center: center || ADDIS_CENTER,
        zoom,
        attributionControl: false,
      });
    } catch {
      setMapUnavailable(true);
      return;
    }

    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-left"
    );
    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "bottom-right"
    );

    map.on("error", () => {
      if (map.isStyleLoaded()) return;

      const stage = fallbackStageRef.current;
      const currentProvider = mapProviderRef.current;
      const currentSubLayer = gebetaSubLayerRef.current;

      try {
        if (currentProvider === "osm") {
          if (stage === 0) {
            fallbackStageRef.current = 1;
            map.setStyle(OSM_RASTER_FALLBACK_STYLE);
            return;
          }
          setMapUnavailable(true);
          return;
        }

        if (currentSubLayer === "satellite") {
          if (stage === 0) {
            fallbackStageRef.current = 1;
            map.setStyle(OSM_RASTER_FALLBACK_STYLE);
            return;
          }
          setMapUnavailable(true);
          return;
        }

        if (stage === 0) {
          fallbackStageRef.current = 1;
          map.setStyle(OPENFREEMAP_STYLE);
        } else if (stage === 1) {
          fallbackStageRef.current = 2;
          map.setStyle(OSM_RASTER_FALLBACK_STYLE);
        } else {
          setMapUnavailable(true);
        }
      } catch {
        setMapUnavailable(true);
      }
    });

    map.on("click", (e) => {
      if (pickModeRef.current) {
        onMapPickRef.current(e.lngLat.lat, e.lngLat.lng);
      }
    });

    map.on("moveend", () => {
      const c = map.getCenter();
      onCenterChangeRef.current?.(c.lat, c.lng);
    });

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      pickMarkerRef.current?.remove();
      centerMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch map style ONLY when Gebeta/OpenStreet or Vector/Satellite toggle changes (never on theme change)
  useEffect(() => {
    const map = mapRef.current;
    const styleKey = `${mapProvider}:${gebetaSubLayer}`;
    if (!map || prevStyleKeyRef.current === styleKey) return;
    prevStyleKeyRef.current = styleKey;
    fallbackStageRef.current = 0;
    setMapUnavailable(false);
    try {
      map.setStyle(getPrimaryStyle(mapProvider, gebetaSubLayer));
    } catch {
      setMapUnavailable(true);
    }
  }, [mapProvider, gebetaSubLayer]);

  // Fly to center when updated externally (e.g. city switch, GPS lock, hub tap, pin select)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const current = map.getCenter();
    const dist =
      Math.abs(current.lng - center[0]) + Math.abs(current.lat - center[1]);
    if (dist > 0.002) {
      map.flyTo({
        center,
        zoom: zoom ?? Math.max(map.getZoom(), 13),
        duration: 550,
      });
    }

    centerMarkerRef.current?.remove();
    const dot = document.createElement("div");
    dot.className =
      "h-3.5 w-3.5 rounded-full border-2 border-white bg-[var(--bg-active)]";
    dot.title = "Search center";
    centerMarkerRef.current = new maplibregl.Marker({ element: dot })
      .setLngLat(center)
      .addTo(map);
  }, [center, zoom]);

  // Render custom transit capsule markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const pin of pins) {
      const [lng, lat] = pin.location.coordinates;
      const isSelected = pin.id === selectedPinId;
      const color = getPinAccentColor(pin);
      const isAlert = pin.kind === "live_alert";
      const fareText = formatFareEtb(pin.fareMinEtb, pin.fareMaxEtb);
      const shortMode =
        TRANSPORT_META[pin.transportType]?.shortLabel ?? "Transit";

      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute(
        "aria-label",
        `${pin.fromPlace} to ${pin.toPlace} (${pin.transportType}${fareText ? `, ${fareText}` : ""})`
      );

      el.style.display = "inline-flex";
      el.style.alignItems = "center";
      el.style.gap = "5px";
      el.style.height = isSelected ? "28px" : "24px";
      el.style.padding = isSelected ? "0 9px" : "0 7px";
      el.style.borderRadius = "9999px";
      el.style.cursor = "pointer";
      el.style.fontSize = "11px";
      el.style.fontWeight = "700";
      el.style.lineHeight = "1";
      el.style.whiteSpace = "nowrap";
      el.style.fontVariantNumeric = "tabular-nums";
      el.style.zIndex = isSelected ? "30" : isAlert ? "20" : "10";
      el.style.transition = "transform 120ms ease";

      if (isAlert) {
        el.style.backgroundColor = isSelected ? "var(--bg-active)" : color;
        el.style.color = isSelected ? "var(--text-on-active)" : "#FFFFFF";
        el.style.border = isSelected
          ? `2px solid ${color}`
          : "1.5px solid #FFFFFF";
        el.style.outline = isSelected ? `2px solid ${color}` : "none";
        el.style.outlineOffset = "2px";

        const badge = document.createElement("span");
        badge.textContent = "!";
        badge.style.display = "inline-flex";
        badge.style.alignItems = "center";
        badge.style.justifyContent = "center";
        badge.style.width = "14px";
        badge.style.height = "14px";
        badge.style.borderRadius = "9999px";
        badge.style.backgroundColor = isSelected
          ? color
          : "rgba(255,255,255,0.22)";
        badge.style.color = "#FFFFFF";
        badge.style.fontSize = "10px";
        badge.style.fontWeight = "800";
        el.appendChild(badge);

        const label = document.createElement("span");
        label.textContent = fareText ?? shortMode;
        el.appendChild(label);
      } else {
        el.style.backgroundColor = isSelected
          ? "var(--bg-active)"
          : "var(--bg-card)";
        el.style.color = isSelected
          ? "var(--text-on-active)"
          : "var(--text-primary)";
        el.style.border = `2px solid ${color}`;
        el.style.outline = isSelected ? `2px solid ${color}` : "none";
        el.style.outlineOffset = "2px";

        const modeDot = document.createElement("span");
        modeDot.style.width = "7px";
        modeDot.style.height = "7px";
        modeDot.style.borderRadius = "9999px";
        modeDot.style.backgroundColor = color;
        modeDot.style.flexShrink = "0";
        el.appendChild(modeDot);

        const label = document.createElement("span");
        label.textContent = fareText ?? shortMode;
        el.appendChild(label);
      }

      if (isSelected) {
        el.style.transform = "scale(1.06)";
      }

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (pickModeRef.current) {
          onMapPickRef.current(lat, lng);
          return;
        }
        onSelectPinRef.current(pin);
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([lng, lat])
        .addTo(map);
      markersRef.current.push(marker);
    }
  }, [pins, selectedPinId]);

  // Render picked coordinates marker when posting
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    pickMarkerRef.current?.remove();
    pickMarkerRef.current = null;

    if (pickMode && pickedCoords) {
      const el = document.createElement("div");
      el.className =
        "flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[var(--minibus-cobalt)] text-xs font-bold text-white";
      el.textContent = "+";
      pickMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([pickedCoords[1], pickedCoords[0]])
        .addTo(map);
    }
  }, [pickMode, pickedCoords]);

  const gebetaLabel = lang === "am" ? "ገበታ" : "Gebeta";
  const osmLabel = lang === "am" ? "ኦፕንስትሪት" : "OpenStreet";
  const vectorLabel = lang === "am" ? "ቬክተር" : "Vector";
  const satelliteLabel = lang === "am" ? "ሳተላይት" : "Satellite";

  return (
    <div className="relative h-full w-full bg-[var(--bg-canvas)]">
      <div
        ref={containerRef}
        className={`h-full w-full ${pickMode ? "cursor-crosshair" : ""}`}
      />

      {/* Map provider (Gebeta / OpenStreet) & Gebeta sub-layer (Vector / Satellite) */}
      <div className="pointer-events-auto absolute right-3 top-[146px] z-20 flex flex-col items-end gap-1.5 md:right-4 md:top-[68px]">
        <div className="inline-flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/85 p-0.5 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setMapProvider("gebeta")}
            className={`inline-flex items-center gap-1 rounded-[10px] px-2.5 py-1 text-xs font-semibold transition-colors ${
              mapProvider === "gebeta"
                ? "bg-[var(--bg-active)] text-[var(--text-on-active)]"
                : "text-[var(--text-primary)] hover:bg-[var(--bg-card)]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{gebetaLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setMapProvider("osm")}
            className={`rounded-[10px] px-2.5 py-1 text-xs font-semibold transition-colors ${
              mapProvider === "osm"
                ? "bg-[var(--bg-active)] text-[var(--text-on-active)]"
                : "text-[var(--text-primary)] hover:bg-[var(--bg-card)]"
            }`}
          >
            {osmLabel}
          </button>
        </div>

        {mapProvider === "gebeta" && (
          <div className="inline-flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/85 p-0.5 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setGebetaSubLayer("vector")}
              className={`rounded-[10px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                gebetaSubLayer === "vector"
                  ? "bg-[var(--minibus-cobalt)] text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {vectorLabel}
            </button>
            <button
              type="button"
              onClick={() => setGebetaSubLayer("satellite")}
              className={`rounded-[10px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                gebetaSubLayer === "satellite"
                  ? "bg-[var(--minibus-cobalt)] text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {satelliteLabel}
            </button>
          </div>
        )}
      </div>

      {mapUnavailable && (
        <div className="pointer-events-auto absolute inset-x-4 top-48 z-20 mx-auto max-w-md rounded-lg border border-[var(--anbessa-amber)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] md:left-[404px] md:right-auto md:top-36">
          <p className="font-semibold text-[var(--anbessa-amber)]">
            {t.mapUnavailableTitle}
          </p>
          <p className="mt-0.5 text-[var(--text-secondary)]">
            {t.mapUnavailableBody}
          </p>
        </div>
      )}

      {pickMode && (
        <div className="pointer-events-none absolute inset-x-0 top-48 z-30 flex justify-center px-4 md:top-36">
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-active)] px-3.5 py-2 text-xs font-medium text-[var(--text-on-active)]">
            <span>{t.tapMapHint}</span>
            {onCancelPick && (
              <button
                type="button"
                onClick={onCancelPick}
                className="shrink-0 rounded border border-[var(--text-on-active)]/30 bg-[var(--text-on-active)]/10 px-2 py-0.5 text-xs font-semibold text-[var(--text-on-active)] hover:bg-[var(--text-on-active)]/20"
              >
                {t.cancel}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
