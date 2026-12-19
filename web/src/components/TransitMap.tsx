"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Minus, Plus, X } from "lucide-react";
import type {
  AppLang,
  PinDTO,
  RouteGeometryResponse,
  ThemeMode,
} from "@/lib/types";
import type { MobileSheetState } from "./PinDetailSheet";
import { getStrings } from "@/lib/i18n";
import {
  ADDIS_CENTER,
  formatFareEtb,
  getPinAccentColor,
  TRANSPORT_META,
} from "@/lib/ui-helpers";

type MapLayerMode = "vector" | "satellite";

export interface NearestTerminalLabel {
  name: string;
  distanceText: string;
  coords: [number, number]; // [lng, lat]
}

interface TransitMapProps {
  pins: PinDTO[];
  selectedPinId: string | null;
  center: [number, number]; // [lng, lat]
  zoom?: number;
  lang?: AppLang;
  theme?: ThemeMode;
  mobileSheetState?: MobileSheetState;
  pickMode: boolean;
  pickedCoords: [number, number] | null;
  onSelectPin: (pin: PinDTO) => void;
  onMapPick: (lat: number, lng: number) => void;
  onCancelPick?: () => void;
  onCenterChange?: (lat: number, lng: number) => void;
  activeRouteGeometry?: RouteGeometryResponse | null;
  routeStops?: { label: string; lat: number; lng: number }[];
  onClearRoute?: () => void;
  nearestTerminalLabel?: NearestTerminalLabel | null;
  onDismissNearestTerminal?: () => void;
}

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

function getPrimaryStyle(
  layer: MapLayerMode
): string | maplibregl.StyleSpecification {
  return layer === "satellite"
    ? GEBETA_SATELLITE_STYLE_URL
    : OSM_RASTER_FALLBACK_STYLE;
}

function groupCoLocatedPins(pins: PinDTO[], selectedPinId: string | null): PinDTO[][] {
  const groups: PinDTO[][] = [];
  const THRESHOLD_DEG = 0.0006; // ~65m
  for (const pin of pins) {
    const [lng, lat] = pin.location.coordinates;
    const match = groups.find((g) => {
      const [glng, glat] = g[0].location.coordinates;
      return (
        Math.abs(glng - lng) <= THRESHOLD_DEG &&
        Math.abs(glat - lat) <= THRESHOLD_DEG
      );
    });
    if (match) {
      match.push(pin);
    } else {
      groups.push([pin]);
    }
  }
  for (const g of groups) {
    if (selectedPinId && g.length > 1) {
      g.sort((a, b) =>
        a.id === selectedPinId ? -1 : b.id === selectedPinId ? 1 : 0
      );
    }
  }
  return groups;
}

export function TransitMap({
  pins,
  selectedPinId,
  center,
  zoom = 11.4,
  lang = "en",
  theme = "light",
  mobileSheetState = "collapsed",
  pickMode,
  pickedCoords,
  onSelectPin,
  onMapPick,
  onCancelPick,
  onCenterChange,
  activeRouteGeometry,
  routeStops = [],
  onClearRoute,
  nearestTerminalLabel = null,
  onDismissNearestTerminal,
}: TransitMapProps) {
  const t = getStrings(lang);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [hoveredCluster, setHoveredCluster] = useState<{
    pins: PinDTO[];
    x: number;
    y: number;
  } | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const routeMarkersRef = useRef<maplibregl.Marker[]>([]);
  const pickMarkerRef = useRef<maplibregl.Marker | null>(null);
  const centerMarkerRef = useRef<maplibregl.Marker | null>(null);
  const nearestTerminalMarkerRef = useRef<maplibregl.Marker | null>(null);
  const fallbackStageRef = useRef<number>(0);

  const [mapLayer, setMapLayer] = useState<MapLayerMode>("vector");
  const [mapUnavailable, setMapUnavailable] = useState(false);

  const mapLayerRef = useRef(mapLayer);
  mapLayerRef.current = mapLayer;
  const prevStyleKeyRef = useRef<MapLayerMode>(mapLayer);

  const pickModeRef = useRef(pickMode);
  pickModeRef.current = pickMode;
  const onMapPickRef = useRef(onMapPick);
  onMapPickRef.current = onMapPick;
  const onSelectPinRef = useRef(onSelectPin);
  onSelectPinRef.current = onSelectPin;
  const onCenterChangeRef = useRef(onCenterChange);
  onCenterChangeRef.current = onCenterChange;
  const onDismissNearestTerminalRef = useRef(onDismissNearestTerminal);
  onDismissNearestTerminalRef.current = onDismissNearestTerminal;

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
      setHoveredCluster(null);
      onMapPickRef.current(e.lngLat.lat, e.lngLat.lng);
    });

    map.on("movestart", () => {
      setHoveredCluster(null);
    });

    map.on("moveend", () => {
      const c = map.getCenter();
      onCenterChangeRef.current?.(c.lat, c.lng);
    });

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      routeMarkersRef.current.forEach((m) => m.remove());
      routeMarkersRef.current = [];
      pickMarkerRef.current?.remove();
      centerMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch map style ONLY when Vector/Satellite toggle changes (never on theme change)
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

  // Keep map pins & center padded above the retractable Nearby spots drawer on mobile
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const applyPadding = () => {
      if (window.innerWidth < 768) {
        const bottomPx =
          mobileSheetState === "collapsed"
            ? 72
            : mobileSheetState === "half"
              ? Math.round(window.innerHeight * 0.48)
              : Math.round(window.innerHeight * 0.76);
        map.setPadding({ top: 155, bottom: bottomPx, left: 0, right: 0 });
      } else {
        map.setPadding({ top: 64, bottom: 0, left: 392, right: 0 });
      }
    };
    applyPadding();
    window.addEventListener("resize", applyPadding);
    return () => window.removeEventListener("resize", applyPadding);
  }, [mobileSheetState]);

  // Fly to center when updated externally (e.g. city switch, GPS lock, hub tap, pin select)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const current = map.getCenter();
    const dist =
      Math.abs(current.lng - center[0]) + Math.abs(current.lat - center[1]);
    const zoomDiff =
      zoom !== undefined ? Math.abs(map.getZoom() - zoom) : 0;
    if (dist > 0.0005 || zoomDiff > 0.25) {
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

  // Render custom transit capsule markers (viewport-culled + zero drop-shadow filter for 60fps pan)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const groups = groupCoLocatedPins(pins, selectedPinId);
    const MAX_VISIBLE_MARKERS = 90;

    const renderVisibleMarkers = () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];

      const bounds = map.getBounds();
      const sw = bounds.getSouthWest();
      const ne = bounds.getNorthEast();
      const latPad = Math.abs(ne.lat - sw.lat) * 0.3;
      const lngPad = Math.abs(ne.lng - sw.lng) * 0.3;
      const minLat = sw.lat - latPad;
      const maxLat = ne.lat + latPad;
      const minLng = sw.lng - lngPad;
      const maxLng = ne.lng + lngPad;

      const visibleGroups: typeof groups = [];
      for (const g of groups) {
        const [lng, lat] = g[0].location.coordinates;
        const hasSelected = g.some((p) => p.id === selectedPinId);
        if (
          hasSelected ||
          (lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng)
        ) {
          visibleGroups.push(g);
          if (visibleGroups.length >= MAX_VISIBLE_MARKERS) break;
        }
      }

      for (const group of visibleGroups) {
      const pin = group[0];
      const isCluster = group.length > 1;
      const [lng, lat] = pin.location.coordinates;
      const isSelected = group.some((p) => p.id === selectedPinId);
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
      el.style.contain = "layout style";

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
        : "rgba(15, 23, 42, 0.90)";
      badgeLabel.style.color = "#FFFFFF";
      badgeLabel.style.border = `1.2px solid ${isSelected ? "#FFFFFF" : "rgba(59, 130, 246, 0.75)"}`;

      const modeThumb = document.createElement("img");
      modeThumb.src = `/icons/transport/${pin.transportType}.png`;
      modeThumb.alt = shortMode;
      modeThumb.style.width = "18px";
      modeThumb.style.height = "14px";
      modeThumb.style.objectFit = "contain";
      modeThumb.style.flexShrink = "0";
      badgeLabel.appendChild(modeThumb);

      const badgeText = document.createElement("span");
      badgeText.textContent = isCluster
        ? `${fareText ?? shortMode} · ${group.length}`
        : (fareText ?? shortMode);
      badgeLabel.appendChild(badgeText);
      el.appendChild(badgeLabel);

      const vehicleFloat = document.createElement("img");
      vehicleFloat.src = `/icons/transport/${pin.transportType}.png`;
      vehicleFloat.alt = "";
      vehicleFloat.style.width = isSelected ? "40px" : "32px";
      vehicleFloat.style.height = isSelected ? "28px" : "22px";
      vehicleFloat.style.objectFit = "contain";
      el.appendChild(vehicleFloat);

      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      const pinWidth = isSelected ? 22 : 18;
      const pinHeight = isSelected ? 28 : 24;
      svg.setAttribute("width", String(pinWidth));
      svg.setAttribute("height", String(pinHeight));
      svg.setAttribute("viewBox", "0 0 24 32");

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

      if (isCluster) {
        el.addEventListener("mouseenter", () => {
          const pt = map.project([lng, lat]);
          setHoveredCluster({ pins: group, x: pt.x, y: pt.y - 54 });
        });
      }

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (pickModeRef.current) {
          onMapPickRef.current(lat, lng);
          return;
        }
        if (isCluster) {
          const pt = map.project([lng, lat]);
          setHoveredCluster({ pins: group, x: pt.x, y: pt.y - 54 });
          return;
        }
        setHoveredCluster(null);
        onSelectPinRef.current(pin);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([lng, lat])
        .addTo(map);
      markersRef.current.push(marker);
    }
    };

    renderVisibleMarkers();
    map.on("moveend", renderVisibleMarkers);
    return () => {
      map.off("moveend", renderVisibleMarkers);
    };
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

  // Render Google-Maps-style route polyline + numbered stop markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const LEG_COLORS = ["#2563EB", "#D97706", "#0F766E", "#7C3AED"];
    const SRC_ID = "guzopin-route-src";
    const CASING_ID = "guzopin-route-casing";
    const LINE_ID = "guzopin-route-line";
    const DASHED_LINE_ID = "guzopin-route-line-dashed";

    const applyRoute = () => {
      routeMarkersRef.current.forEach((m) => m.remove());
      routeMarkersRef.current = [];

      if (map.getLayer(DASHED_LINE_ID)) map.removeLayer(DASHED_LINE_ID);
      if (map.getLayer(LINE_ID)) map.removeLayer(LINE_ID);
      if (map.getLayer(CASING_ID)) map.removeLayer(CASING_ID);
      if (map.getSource(SRC_ID)) map.removeSource(SRC_ID);

      if (!activeRouteGeometry || activeRouteGeometry.legs.length === 0) {
        return;
      }

      const features = activeRouteGeometry.legs.map((leg, idx) => ({
        type: "Feature" as const,
        properties: {
          color: LEG_COLORS[idx % LEG_COLORS.length],
          isStraight: leg.provider === "straight",
        },
        geometry: {
          type: "LineString" as const,
          coordinates: leg.coordinates,
        },
      }));

      map.addSource(SRC_ID, {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features,
        },
      });

      map.addLayer({
        id: CASING_ID,
        type: "line",
        source: SRC_ID,
        layout: {
          "line-join": "round",
          "line-cap": "round",
        },
        paint: {
          "line-color": "#FFFFFF",
          "line-width": 8,
          "line-opacity": 0.9,
        },
      });

      map.addLayer({
        id: LINE_ID,
        type: "line",
        source: SRC_ID,
        filter: ["!=", ["get", "isStraight"], true],
        layout: {
          "line-join": "round",
          "line-cap": "round",
        },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 4.5,
          "line-opacity": 0.95,
        },
      });

      map.addLayer({
        id: DASHED_LINE_ID,
        type: "line",
        source: SRC_ID,
        filter: ["==", ["get", "isStraight"], true],
        layout: {
          "line-join": "round",
          "line-cap": "round",
        },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 4,
          "line-opacity": 0.85,
          "line-dasharray": [2, 2],
        },
      });

      const bounds = new maplibregl.LngLatBounds();
      for (const leg of activeRouteGeometry.legs) {
        for (const coord of leg.coordinates) {
          bounds.extend(coord);
        }
      }

      routeStops.forEach((stop, idx) => {
        const el = document.createElement("div");
        const isLast = idx === routeStops.length - 1;
        el.className =
          "flex h-6 min-w-[24px] items-center justify-center rounded-full border-2 border-white px-1.5 text-[11px] font-extrabold text-white shadow-md";
        el.style.backgroundColor = isLast
          ? "#DC2626"
          : LEG_COLORS[idx % LEG_COLORS.length];
        el.textContent = String(idx + 1);
        el.title = stop.label;
        const m = new maplibregl.Marker({ element: el })
          .setLngLat([stop.lng, stop.lat])
          .addTo(map);
        routeMarkersRef.current.push(m);
        bounds.extend([stop.lng, stop.lat]);
      });

      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: { top: 140, bottom: 90, left: 60, right: 60 },
          maxZoom: 15,
          duration: 550,
        });
      }
    };

    if (map.isStyleLoaded()) {
      applyRoute();
    } else {
      map.once("style.load", applyRoute);
    }

    return () => {
      map.off("style.load", applyRoute);
    };
  }, [activeRouteGeometry, routeStops, mapLayer]);

  // Pointy clay/porcelain tooltip anchored on the nearest terminal
  useEffect(() => {
    const map = mapRef.current;
    nearestTerminalMarkerRef.current?.remove();
    nearestTerminalMarkerRef.current = null;

    if (!map || !nearestTerminalLabel) return;

    const wrapper = document.createElement("div");
    wrapper.style.position = "relative";
    wrapper.style.display = "flex";
    wrapper.style.flexDirection = "column";
    wrapper.style.alignItems = "center";
    wrapper.style.pointerEvents = "auto";
    wrapper.style.zIndex = "35";

    const pill = document.createElement("div");
    pill.style.display = "inline-flex";
    pill.style.alignItems = "center";
    pill.style.gap = "8px";
    pill.style.maxWidth = "300px";
    pill.style.padding = "8px 10px";
    pill.style.borderRadius = "14px";
    pill.style.border = "2px solid #2563EB";
    pill.style.backgroundColor = theme === "dark" ? "#0F172A" : "#FFFFFF";
    pill.style.color = theme === "dark" ? "#F8FAFC" : "#0F172A";
    pill.style.boxShadow =
      theme === "dark"
        ? "0 12px 28px rgba(0,0,0,0.55)"
        : "0 12px 28px rgba(37,99,235,0.22)";

    const badgeIcon = document.createElement("span");
    badgeIcon.textContent = "📍";
    badgeIcon.style.display = "inline-flex";
    badgeIcon.style.alignItems = "center";
    badgeIcon.style.justifyContent = "center";
    badgeIcon.style.width = "24px";
    badgeIcon.style.height = "24px";
    badgeIcon.style.borderRadius = "8px";
    badgeIcon.style.backgroundColor = "#2563EB";
    badgeIcon.style.color = "#FFFFFF";
    badgeIcon.style.fontSize = "12px";
    badgeIcon.style.flexShrink = "0";
    pill.appendChild(badgeIcon);

    const textWrap = document.createElement("div");
    textWrap.style.display = "flex";
    textWrap.style.flexDirection = "column";
    textWrap.style.minWidth = "0";

    const kicker = document.createElement("span");
    kicker.style.fontSize = "9.5px";
    kicker.style.fontWeight = "800";
    kicker.style.letterSpacing = "0.04em";
    kicker.style.textTransform = "uppercase";
    kicker.style.color = "#2563EB";
    kicker.textContent = lang === "am" ? "ቅርብ ተርሚናል" : "Nearest Terminal";
    textWrap.appendChild(kicker);

    const nameRow = document.createElement("div");
    nameRow.style.display = "flex";
    nameRow.style.alignItems = "center";
    nameRow.style.gap = "6px";

    const textEl = document.createElement("span");
    textEl.style.fontSize = "12px";
    textEl.style.fontWeight = "800";
    textEl.style.lineHeight = "1.2";
    textEl.style.overflow = "hidden";
    textEl.style.textOverflow = "ellipsis";
    textEl.style.whiteSpace = "nowrap";
    textEl.textContent = nearestTerminalLabel.name;
    nameRow.appendChild(textEl);

    const distPill = document.createElement("span");
    distPill.style.fontSize = "10.5px";
    distPill.style.fontWeight = "800";
    distPill.style.fontVariantNumeric = "tabular-nums";
    distPill.style.padding = "1px 6px";
    distPill.style.borderRadius = "9999px";
    distPill.style.backgroundColor = "rgba(37,99,235,0.14)";
    distPill.style.color = theme === "dark" ? "#93C5FD" : "#1D4ED8";
    distPill.style.flexShrink = "0";
    distPill.textContent = nearestTerminalLabel.distanceText;
    nameRow.appendChild(distPill);

    textWrap.appendChild(nameRow);
    pill.appendChild(textWrap);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", lang === "am" ? "ዝጋ" : "Dismiss");
    closeBtn.textContent = "×";
    closeBtn.style.display = "inline-flex";
    closeBtn.style.alignItems = "center";
    closeBtn.style.justifyContent = "center";
    closeBtn.style.width = "20px";
    closeBtn.style.height = "20px";
    closeBtn.style.borderRadius = "9999px";
    closeBtn.style.border = "none";
    closeBtn.style.backgroundColor = "var(--bg-subtle)";
    closeBtn.style.color = "var(--text-muted)";
    closeBtn.style.fontSize = "14px";
    closeBtn.style.fontWeight = "700";
    closeBtn.style.lineHeight = "1";
    closeBtn.style.cursor = "pointer";
    closeBtn.style.flexShrink = "0";
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      onDismissNearestTerminalRef.current?.();
    });
    pill.appendChild(closeBtn);

    const arrow = document.createElement("div");
    arrow.style.width = "10px";
    arrow.style.height = "10px";
    arrow.style.marginTop = "-6px";
    arrow.style.transform = "rotate(45deg)";
    arrow.style.backgroundColor = theme === "dark" ? "#0F172A" : "#FFFFFF";
    arrow.style.borderRight = "2px solid #2563EB";
    arrow.style.borderBottom = "2px solid #2563EB";

    wrapper.appendChild(pill);
    wrapper.appendChild(arrow);

    nearestTerminalMarkerRef.current = new maplibregl.Marker({
      element: wrapper,
      anchor: "bottom",
      offset: [0, -14],
    })
      .setLngLat(nearestTerminalLabel.coords)
      .addTo(map);

    return () => {
      nearestTerminalMarkerRef.current?.remove();
      nearestTerminalMarkerRef.current = null;
    };
  }, [nearestTerminalLabel, lang, theme]);

  const vectorLabel = lang === "am" ? "ቬክተር" : "Vector";
  const satelliteLabel = lang === "am" ? "ሳተላይት" : "Satellite";

  const sheetControlBottom =
    mobileSheetState === "collapsed"
      ? "bottom-[76px]"
      : mobileSheetState === "half"
        ? "bottom-[calc(48dvh+12px)]"
        : "hidden md:block";

  const zoomControlBottom =
    mobileSheetState === "collapsed"
      ? "bottom-[132px]"
      : mobileSheetState === "half"
        ? "bottom-[calc(48dvh+68px)]"
        : "hidden md:flex";

  return (
    <div className="relative h-full w-full bg-[var(--bg-canvas)]">
      <div
        ref={containerRef}
        className={`h-full w-full ${pickMode ? "cursor-crosshair" : ""}`}
      />

      {/* Map Layer (Vector / Satellite) switcher — follows retractable sheet on mobile */}
      <div
        className={`pointer-events-auto fixed left-3 z-20 transition-[bottom] duration-200 md:bottom-auto md:left-auto md:right-4 md:top-[64px] ${sheetControlBottom}`}
      >
        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-glass)] p-1 shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={() => setMapLayer("vector")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              mapLayer === "vector"
                ? "bg-[var(--minibus-cobalt)] text-white"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
            }`}
          >
            {vectorLabel}
          </button>
          <button
            type="button"
            onClick={() => setMapLayer("satellite")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              mapLayer === "satellite"
                ? "bg-[var(--minibus-cobalt)] text-white"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
            }`}
          >
            {satelliteLabel}
          </button>
        </div>
      </div>

      {/* Custom Zoom + / - buttons — follows retractable sheet + Pin Spot button on mobile */}
      <div
        className={`pointer-events-auto fixed right-3 z-20 flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-glass)] shadow-lg backdrop-blur-md transition-[bottom] duration-200 md:bottom-24 md:right-6 md:flex ${zoomControlBottom}`}
      >
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn({ duration: 220 })}
          aria-label="Zoom in"
          className="flex h-9 w-9 items-center justify-center border-b border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-card)]"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut({ duration: 220 })}
          aria-label="Zoom out"
          className="flex h-9 w-9 items-center justify-center text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-card)]"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>

      {hoveredCluster && (
        <div
          style={{
            left: Math.max(16, Math.min(hoveredCluster.x - 145, (containerRef.current?.clientWidth ?? 600) - 306)),
            top: Math.max(16, hoveredCluster.y),
            transform: "translateY(-100%)",
          }}
          className="pointer-events-auto absolute z-40 w-[290px]"
        >
          <div className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-2.5">
            <span className="text-[11.5px] font-bold text-[var(--text-primary)]">
              {hoveredCluster.pins.length} routes at this stop
            </span>
            <button
              type="button"
              onClick={() => setHoveredCluster(null)}
              aria-label="Close"
              className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <ul className="no-scrollbar max-h-64 divide-y divide-[var(--border-hairline)] overflow-y-auto">
            {hoveredCluster.pins.map((p) => {
              const meta = TRANSPORT_META[p.transportType];
              const pFare = formatFareEtb(p.fareMinEtb, p.fareMaxEtb);
              const isSel = p.id === selectedPinId;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setHoveredCluster(null);
                      onSelectPinRef.current(p);
                    }}
                    className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-[#1F6F50]/8 ${
                      isSel ? "bg-[#1F6F50]/12" : ""
                    }`}
                  >
                    <img
                      src={`/icons/transport/${p.transportType}.png`}
                      alt={meta?.shortLabel ?? p.transportType}
                      className="h-6 w-8 shrink-0 object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-[var(--text-primary)]">
                        {p.fromPlace} → {p.toPlace}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-[var(--text-muted)]">
                        <span className="font-semibold" style={{ color: meta?.color }}>
                          {meta?.shortLabel ?? p.transportType}
                        </span>
                        {pFare && (
                          <span className="tabular-nums font-bold text-[var(--text-secondary)]">
                            · {pFare}
                          </span>
                        )}
                        {p.landmark && (
                          <span className="truncate">· {p.landmark}</span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
          </div>
        </div>
      )}

      {activeRouteGeometry && activeRouteGeometry.legs.length > 0 && onClearRoute && (
        <div className="pointer-events-auto fixed bottom-24 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-active)] px-3.5 py-1.5 text-xs font-bold text-[var(--text-on-active)] shadow-lg md:bottom-6">
          <span className="tabular-nums">
            {(() => {
              const km = (activeRouteGeometry.totalDistanceMeters / 1000).toFixed(1);
              const mins = activeRouteGeometry.totalDurationSeconds
                ? Math.max(1, Math.round(activeRouteGeometry.totalDurationSeconds / 60))
                : null;
              return mins ? `~${mins} min · ${km} km` : `${km} km`;
            })()}
          </span>
          <button
            type="button"
            onClick={onClearRoute}
            className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[11px] hover:bg-white/25"
          >
            <X className="h-3 w-3" />
            <span>{lang === "am" ? "አጽዳ" : "Clear"}</span>
          </button>
        </div>
      )}

      {mapUnavailable && (
        <div className="pointer-events-auto absolute inset-x-4 top-48 z-20 mx-auto max-w-md rounded-lg border border-[var(--anbessa-amber)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] md:left-[416px] md:right-4 md:top-[158px]">
          <p className="font-semibold text-[var(--anbessa-amber)]">
            {t.mapUnavailableTitle}
          </p>
          <p className="mt-0.5 text-[var(--text-secondary)]">
            {t.mapUnavailableBody}
          </p>
        </div>
      )}

      {pickMode && (
        <div className="pointer-events-none absolute inset-x-0 top-48 z-30 flex justify-center px-4 md:left-[404px] md:right-4 md:top-[158px]">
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
