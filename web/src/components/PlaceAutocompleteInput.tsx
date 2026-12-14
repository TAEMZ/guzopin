"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import type { AppLang, CityDTO, GeocodeResult } from "@/lib/types";

interface PlaceAutocompleteInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelectResult?: (result: GeocodeResult) => void;
  activeCity: CityDTO;
  lang: AppLang;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  wrapperClassName?: string;
}

export function PlaceAutocompleteInput({
  value,
  onChange,
  onSelectResult,
  activeCity,
  lang,
  placeholder,
  ariaLabel,
  className,
  wrapperClassName = "relative min-w-0 flex-1",
}: PlaceAutocompleteInputProps) {
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const skipFetchRef = useRef(false);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (skipFetchRef.current) {
      skipFetchRef.current = false;
      return;
    }
    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }

    const qLower = q.toLowerCase();
    const localHubs: GeocodeResult[] = activeCity.hubs
      .filter((h) => {
        const name = lang === "am" ? h.nameAm : h.name;
        return (
          h.name.toLowerCase().includes(qLower) ||
          h.nameAm.toLowerCase().includes(qLower) ||
          name.toLowerCase().includes(qLower)
        );
      })
      .map((h) => ({
        name: lang === "am" ? h.nameAm : h.name,
        displayName: `${lang === "am" ? h.nameAm : h.name}, ${activeCity.name}`,
        lat: h.lat,
        lng: h.lng,
        provider: "local",
      }));

    if (localHubs.length > 0 && open) {
      setSuggestions(localHubs.slice(0, 6));
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/geocode?q=${encodeURIComponent(q)}&city=${encodeURIComponent(activeCity.slug)}`
        );
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as { results?: GeocodeResult[] };
        const remote = json.results ?? [];
        const merged: GeocodeResult[] = [];
        const seen = new Set<string>();
        for (const item of [...localHubs, ...remote]) {
          const k = item.name.trim().toLowerCase();
          if (!seen.has(k)) {
            seen.add(k);
            merged.push(item);
          }
        }
        if (!cancelled) {
          setSuggestions(merged.slice(0, 6));
        }
      } catch {
        // Keep local hubs on error
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, activeCity, lang, open]);

  return (
    <div ref={containerRef} className={wrapperClassName}>
      <input
        type="text"
        value={value}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        onChange={(e) => {
          setOpen(true);
          onChange(e.target.value);
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={className}
      />

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="no-scrollbar absolute left-0 right-0 top-full z-50 mt-1 max-h-56 min-w-[220px] overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 shadow-xl"
        >
          {suggestions.map((item, idx) => (
            <li key={`${item.name}-${idx}`}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  skipFetchRef.current = true;
                  onChange(item.name);
                  onSelectResult?.(item);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-card)]"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold text-[var(--text-primary)]">
                    {item.name}
                  </div>
                  <div className="truncate text-[10.5px] text-[var(--text-muted)]">
                    {item.displayName}
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
