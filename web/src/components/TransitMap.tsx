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

type MapLayerMode = "vector" | "satellite";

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

const GEBETA_VECTOR_STYLE_URL = "/api/map/style?kind=standard";
const GEBETA_SATELLITE_STYLE_URL = "/api/map/style?kind=raster";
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

function getPrimaryStyle(layer: MapLayerMode): string {
  return layer === "satellite"
    ? GEBETA_SATELLITE_STYLE_URL
    : GEBETA_VECTOR_STYLE_URL;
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

  const [mapLayer, setMapLayer] = useState<MapLayerMode>("vector");
  const [mapUnavailable, setMapUnavailable] = useState(false);

  const mapLayerRef = useRef(mapLayer);
  mapLayerRef.current = mapLayer;
  const prevStyleKeyRef = useRef<string>(mapLayer);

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
        style: getPrimaryStyle(mapLayerRef.current),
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

    map.on("error", (ev) => {
      // Never blow away Gebeta Vector/Satellite on individual tile/font 404/502 errors.
      // Only fall back if the style JSON itself failed to load.
      if (map.isStyleLoaded()) return;
      const errMsg =
        ev && typeof ev === "object" && "error" in ev && ev.error
          ? String((ev.error as Error).message || ev.error)
          : "";
      const isTileOrFontError =
        "tile" in (ev as object) ||
        errMsg.includes("/api/map/tiles/") ||
        errMsg.includes("/fonts/");
      if (isTileOrFontError) return;

      const stage = fallbackStageRef.current;

      try {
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

  // Switch map style ONLY when Vector / Satellite toggle changes (never on theme change)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevStyleKeyRef.current === mapLayer) return;
    prevStyleKeyRef.current = mapLayer;
    fallbackStageRef.current = 0;
    setMapUnavailable(false);
    try {
      map.setStyle(getPrimaryStyle(mapLayer));
    } catch {
      setMapUnavailable(true);
    }
  }, [mapLayer]);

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

      el.style.display = "flex";
      el.style.flexDirection = "column";
      el.style.alignItems = "center";
      el.style.cursor = "pointer";
      el.style.background = "transparent";
      el.style.border = "none";
      el.style.padding = "0";
      el.style.zIndex = isSelected ? "30" : isAlert ? "20" : "10";
      el.style.transition = "transform 120ms ease";

      const badgeLabel = document.createElement("span");
      badgeLabel.style.display = "inline-flex";
      badgeLabel.style.alignItems = "center";
      badgeLabel.style.gap = "4px";
      badgeLabel.style.marginBottom = "2px";
      badgeLabel.style.padding = "2px 7px";
      badgeLabel.style.borderRadius = "9999px";
      badgeLabel.style.fontSize = "10.5px";
      badgeLabel.style.fontWeight = "700";
      badgeLabel.style.lineHeight = "1.1";
      badgeLabel.style.whiteSpace = "nowrap";
      badgeLabel.style.fontVariantNumeric = "tabular-nums";
      badgeLabel.style.backgroundColor = isSelected
        ? "#EA4335"
        : "rgba(15, 23, 42, 0.88)";
      badgeLabel.style.color = "#FFFFFF";
      badgeLabel.style.border = `1.2px solid ${isSelected ? "#FFFFFF" : "rgba(59, 130, 246, 0.75)"}`;
      badgeLabel.style.boxShadow = "0 2px 6px rgba(0,0,0,0.28)";

      const modeThumb = document.createElement("img");
      modeThumb.src = `/icons/transport/${pin.transportType}.png`;
      modeThumb.alt = shortMode;
      modeThumb.style.width = "18px";
      modeThumb.style.height = "14px";
      modeThumb.style.objectFit = "contain";
      modeThumb.style.flexShrink = "0";
      badgeLabel.appendChild(modeThumb);

      const badgeText = document.createElement("span");
      badgeText.textContent = fareText ?? shortMode;
      badgeLabel.appendChild(badgeText);
      el.appendChild(badgeLabel);

      const vehicleFloat = document.createElement("img");
      vehicleFloat.src = `/icons/transport/${pin.transportType}.png`;
      vehicleFloat.alt = "";
      vehicleFloat.style.width = isSelected ? "40px" : "32px";
      vehicleFloat.style.height = isSelected ? "28px" : "22px";
      vehicleFloat.style.objectFit = "contain";
      vehicleFloat.style.filter = "drop-shadow(0 2px 4px rgba(0,0,0,0.45))";
      el.appendChild(vehicleFloat);

      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      const pinWidth = isSelected ? 22 : 18;
      const pinHeight = isSelected ? 28 : 24;
      svg.setAttribute("width", String(pinWidth));
      svg.setAttribute("height", String(pinHeight));
      svg.setAttribute("viewBox", "0 0 24 32");
      svg.style.filter = "drop-shadow(0 2px 4px rgba(0,0,0,0.32))";

      const drop = document.createElementNS(svgNS, "path");
      drop.setAttribute(
        "d",
        "M12 0C5.373 0 0 5.373 0 12c0 8.25 12 20 12 20s12-11.75 12-20C24 5.373 18.627 0 12 0z"
      );
      drop.setAttribute("fill", isAlert ? "#D93025" : "#EA4335");
      drop.setAttribute("stroke", "#FFFFFF");
      drop.setAttribute("stroke-width", "1.5");
      svg.appendChild(drop);

      const dot = document.createElementNS(svgNS, "circle");
      dot.setAttribute("cx", "12");
      dot.setAttribute("cy", "11");
      dot.setAttribute("r", "4.2");
      dot.setAttribute("fill", "#FFFFFF");
      svg.appendChild(dot);

      el.appendChild(svg);

      if (isSelected) {
        el.style.transform = "scale(1.08)";
      }

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (pickModeRef.current) {
          onMapPickRef.current(lat, lng);
          return;
        }
        onSelectPinRef.current(pin);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: "bottom" })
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

  const vectorLabel = lang === "am" ? "ቬክተር" : "Vector";
  const satelliteLabel = lang === "am" ? "ሳተላይት" : "Satellite";

  return (
    <div className="relative h-full w-full bg-[var(--bg-canvas)]">
      <div
        ref={containerRef}
        className={`h-full w-full ${pickMode ? "cursor-crosshair" : ""}`}
      />

      {/* Gebeta Vector / Satellite layer toggle */}
      <div className="pointer-events-auto absolute right-3 top-[146px] z-20 md:right-4 md:top-[68px]">
        <div className="inline-flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/85 p-0.5 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setMapLayer("vector")}
            className={`inline-flex items-center gap-1 rounded-[10px] px-2.5 py-1 text-xs font-semibold transition-colors ${
              mapLayer === "vector"
                ? "bg-[var(--bg-active)] text-[var(--text-on-active)]"
                : "text-[var(--text-primary)] hover:bg-[var(--bg-card)]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{vectorLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setMapLayer("satellite")}
            className={`rounded-[10px] px-2.5 py-1 text-xs font-semibold transition-colors ${
              mapLayer === "satellite"
                ? "bg-[var(--bg-active)] text-[var(--text-on-active)]"
                : "text-[var(--text-primary)] hover:bg-[var(--bg-card)]"
            }`}
          >
            {satelliteLabel}
          </button>
        </div>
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
