"use client";

import { useState } from "react";
import {
  Check,
  ChevronLeft,
  Compass,
  Crown,
  MapPin,
  Route,
  ShieldCheck,
  X,
} from "lucide-react";
import type { AppLang } from "@/lib/types";
import { getStrings } from "@/lib/i18n";
import { QUEUE_STATUS_META, QUEUE_STATUS_ORDER } from "@/lib/ui-helpers";

interface OnboardingModalProps {
  open: boolean;
  lang: AppLang;
  isPro?: boolean;
  onClose: () => void;
  onStartProCheckout: () => void;
}

export function OnboardingModal({
  open,
  lang,
  isPro = false,
  onClose,
  onStartProCheckout,
}: OnboardingModalProps) {
  const [page, setPage] = useState<0 | 1 | 2>(0);
  const t = getStrings(lang);

  if (!open) return null;

  const handleClose = () => {
    setPage(0);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.appName}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-0 md:items-center md:p-4"
    >
      <div className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] md:max-w-lg md:rounded-2xl">
        {/* Top bar with step progress bars + skip */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
          <div className="flex items-center gap-1.5">
            {[0, 1, 2].map((idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Step ${idx + 1}`}
                onClick={() => setPage(idx as 0 | 1 | 2)}
                className={`h-1.5 rounded-full transition-all ${
                  page === idx
                    ? "w-8 bg-[#2563EB]"
                    : idx < page
                      ? "w-4 bg-[#60A5FA]"
                      : "w-4 bg-[var(--border-hairline)]"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
            >
              {t.onboardingSkip}
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label={t.cancel}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {page === 0 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#60A5FA] to-[#2563EB] text-white">
                  <MapPin className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
                  {t.onboardingPage1Title}
                </h2>
              </div>

              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {t.onboardingPage1Body}
              </p>

              {/* Live Queue Meter preview */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                  <span>{t.queueLabel}</span>
                  <span className="tabular-nums text-[11px] font-medium text-[var(--text-muted)]">
                    Megenagna - Bole
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {QUEUE_STATUS_ORDER.map((qs) => {
                    const active = qs === "moving";
                    const color = QUEUE_STATUS_META[qs].color;
                    return (
                      <div
                        key={qs}
                        style={{
                          borderColor: active ? color : "var(--border-hairline)",
                          backgroundColor: active ? color : "var(--bg-surface)",
                          color: active ? "#FFFFFF" : color,
                        }}
                        className="rounded-md border px-1.5 py-1.5 text-center text-[11px] font-semibold"
                      >
                        {t.queueStatuses[qs]}
                      </div>
                    );
                  })}
                </div>
              </div>

              <ul className="space-y-2 text-xs text-[var(--text-primary)]">
                <li className="flex items-start gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                  <span>{t.onboardingPage1Point1}</span>
                </li>
                <li className="flex items-start gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                  <span>{t.onboardingPage1Point2}</span>
                </li>
              </ul>
            </div>
          )}

          {page === 1 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#60A5FA] to-[#2563EB] text-white">
                  <Route className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
                  {t.onboardingPage2Title}
                </h2>
              </div>

              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {t.onboardingPage2Body}
              </p>

              {/* 2-Leg transfer + Trust score preview */}
              <div className="rounded-xl border border-[#3B82F6]/30 bg-[#3B82F6]/10 p-3.5">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                  <span className="inline-flex items-center gap-1.5 text-[#2563EB]">
                    <Compass className="h-3.5 w-3.5" />
                    {t.transferAt("Megenagna")}
                  </span>
                  <span className="tabular-nums font-extrabold text-[#2563EB]">
                    25-35 ETB
                  </span>
                </div>
                <div className="mt-2 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {t.leg1}: Piassa - Megenagna
                    </span>
                    <span className="tabular-nums font-semibold text-[#2563EB]">
                      15 ETB
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {t.leg2}: Megenagna - CMC
                    </span>
                    <span className="tabular-nums font-semibold text-[#2563EB]">
                      15 ETB
                    </span>
                  </div>
                </div>
              </div>

              <ul className="space-y-2 text-xs text-[var(--text-primary)]">
                <li className="flex items-start gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--confirm-pine)]" />
                  <span>{t.onboardingPage2Point1}</span>
                </li>
                <li className="flex items-start gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--confirm-pine)]" />
                  <span>{t.onboardingPage2Point2}</span>
                </li>
              </ul>
            </div>
          )}

          {page === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#60A5FA] to-[#2563EB] text-white">
                  <Crown className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
                  {t.onboardingPage3Title}
                </h2>
              </div>

              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {t.onboardingPage3Body}
              </p>

              <div className="space-y-3">
                {/* Free Plan */}
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {t.planFreeTitle}
                    </span>
                    <span className="tabular-nums text-xs font-bold text-[var(--text-secondary)]">
                      {t.planFreePrice}
                    </span>
                  </div>
                  <ul className="mt-2.5 space-y-1.5 text-xs text-[var(--text-secondary)]">
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--confirm-pine)]" />
                      <span>{t.planFreeFeature1}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--confirm-pine)]" />
                      <span>{t.planFreeFeature2}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--confirm-pine)]" />
                      <span>{t.planFreeFeature3}</span>
                    </li>
                  </ul>
                </div>

                {/* 1-Year Pro Plan */}
                <div className="rounded-xl border-2 border-[#3B82F6] bg-[#3B82F6]/10 p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-extrabold text-[var(--text-primary)]">
                      {t.planProTitle}
                    </span>
                    <span className="tabular-nums text-sm font-black text-[#2563EB]">
                      {t.planProPrice}
                    </span>
                  </div>
                  <ul className="mt-2.5 space-y-1.5 text-xs text-[var(--text-primary)]">
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                      <span>{t.planProFeature1}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                      <span>{t.planProFeature2}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                      <span>{t.planProFeature3}</span>
                    </li>
                  </ul>

                  {!isPro && (
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        onStartProCheckout();
                      }}
                      className="mt-3.5 w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                    >
                      {t.upgradeProBtn}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer navigation */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-3">
          {page > 0 ? (
            <button
              type="button"
              onClick={() => setPage((p) => (p === 2 ? 1 : 0))}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {t.onboardingBack}
            </button>
          ) : (
            <div />
          )}

          {page < 2 ? (
            <button
              type="button"
              onClick={() => setPage((p) => (p === 0 ? 1 : 2))}
              className="rounded-lg bg-[#2563EB] px-5 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
            >
              {t.onboardingNext}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              {t.onboardingGetStarted}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
