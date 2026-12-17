"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Check, MapPin, Search, X } from "lucide-react";
import type { AppLang, CityDTO } from "@/lib/types";
import { haversineKm } from "@/lib/cities";
import { getStrings } from "@/lib/i18n";

interface CityPickerModalProps {
  open: boolean;
  cities: CityDTO[];
  activeCity: CityDTO;
  nearestCitySlug?: string | null;
  gpsCoords?: [number, number] | null; // [lat, lng]
  lang: AppLang;
  onSelectCity: (city: CityDTO) => void;
  onClose: () => void;
}

export function CityPickerModal({
  open,
  cities,
  activeCity,
  nearestCitySlug,
  gpsCoords,
  lang,
  onSelectCity,
  onClose,
}: CityPickerModalProps) {
  const [query, setQuery] = useState("");
  const t = getStrings(lang);

  const sortedAndFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const withDist = cities.map((c) => {
      const distanceKm = gpsCoords
        ? Math.round(
            haversineKm(gpsCoords[0], gpsCoords[1], c.center.lat, c.center.lng) *
              10
          ) / 10
        : null;
      return { city: c, distanceKm };
    });

    if (gpsCoords) {
      withDist.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }

    if (!q) return withDist;
    return withDist.filter(
      ({ city }) =>
        city.name.toLowerCase().includes(q) ||
        city.nameAm.includes(query.trim()) ||
        city.region.toLowerCase().includes(q) ||
        city.slug.includes(q)
    );
  }, [cities, query, gpsCoords]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.selectCity}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-4"
    >
      <div className="flex max-h-[85dvh] w-full flex-col rounded-t-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] md:max-w-md md:rounded-xl">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              {t.selectCity}
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              {t.allEthiopiaCities}
            </p>
          </div>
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

        <div className="border-b border-[var(--border-hairline)] p-3">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 focus-within:border-[var(--minibus-cobalt)]">
            <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchCitiesPlaceholder}
              autoFocus
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {sortedAndFiltered.length === 0 ? (
            <p className="p-6 text-center text-xs text-[var(--text-muted)]">
              {t.noCitiesMatch}
            </p>
          ) : (
            sortedAndFiltered.map(({ city, distanceKm }) => {
              const isSelected = city.slug === activeCity.slug;
              const isNearest = city.slug === nearestCitySlug;
              return (
                <button
                  key={city.slug}
                  type="button"
                  onClick={() => {
                    onSelectCity(city);
                    setQuery("");
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                    isSelected
                      ? "border-[var(--minibus-cobalt)] bg-[var(--minibus-cobalt)]/10"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        isSelected
                          ? "bg-[var(--minibus-cobalt)] text-white"
                          : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                      }`}
                    >
                      <MapPin className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {lang === "am" ? city.nameAm : city.name}
                        </span>
                        <span className="truncate text-xs text-[var(--text-muted)]">
                          {lang === "am" ? city.name : city.nameAm}
                        </span>
                        {isNearest && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--confirm-pine)]/12 px-2 py-0.5 text-[10px] font-semibold text-[var(--confirm-pine)]">
                            {t.nearestCityBadge}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {city.region}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {city.hubs.length > 0 && (
                      <span className="tabular-nums rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)]">
                        {city.hubs.length} hubs
                      </span>
                    )}
                    {distanceKm !== null && (
                      <span className="tabular-nums text-xs text-[var(--text-muted)]">
                        {distanceKm} km
                      </span>
                    )}
                    {isSelected && (
                      <Check className="h-4 w-4 text-[var(--minibus-cobalt)]" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
