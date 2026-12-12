"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { AppLang, PinDTO } from "@/lib/types";
import { getStrings } from "@/lib/i18n";
import { ADDIS_CENTER, getPinAccentColor } from "@/lib/ui-helpers";

interface TransitMapProps {
  pins: PinDTO[];
  selectedPinId: string | null;
  center: [number, number]; // [lng, lat]
  zoom?: number;
  lang?: AppLang;
  pickMode: boolean;
  pickedCoords: [number, number] | null;
  onSelectPin: (pin: PinDTO) => void;
  onMapPick: (lat: number, lng: number) => void;
  onCancelPick?: () => void;
  onCenterChange?: (lat: number, lng: number) => void;
}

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

export function TransitMap({
  pins,
  selectedPinId,
  center,
  zoom = 12.6,
  lang = "en",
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
  const fallbackAppliedRef = useRef(false);

  const [mapUnavailable, setMapUnavailable] = useState(false);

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
        style: OPENFREEMAP_STYLE,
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
      if (!fallbackAppliedRef.current) {
        fallbackAppliedRef.current = true;
        try {
          map.setStyle(OSM_RASTER_FALLBACK_STYLE);
        } catch {
          setMapUnavailable(true);
        }
      } else {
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

  // Render pin markers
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

      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute(
        "aria-label",
        `${pin.fromPlace} to ${pin.toPlace} (${pin.transportType})`
      );
      el.style.width = isSelected ? "32px" : isAlert ? "26px" : "24px";
      el.style.height = isSelected ? "32px" : isAlert ? "26px" : "24px";
      el.style.borderRadius = isAlert ? "6px" : "9999px";
      el.style.backgroundColor = isSelected ? "var(--bg-active)" : color;
      el.style.border = isSelected
        ? `3px solid ${color}`
        : "2px solid #FFFFFF";
      el.style.cursor = "pointer";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.color = isSelected ? "var(--text-on-active)" : "#FFFFFF";
      el.style.fontSize = "11px";
      el.style.fontWeight = "700";
      el.style.zIndex = isSelected ? "20" : isAlert ? "15" : "10";
      el.textContent = isAlert ? "!" : "";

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

  return (
    <div className="relative h-full w-full bg-[var(--bg-canvas)]">
      <div
        ref={containerRef}
        className={`h-full w-full ${pickMode ? "cursor-crosshair" : ""}`}
      />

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
