"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  HelpCircle,
  Layers,
  MapPin,
  MessageSquare,
  Search,
  User,
  X,
} from "lucide-react";
import type { AppLang } from "@/lib/types";

interface FeatureTourOverlayProps {
  open: boolean;
  lang: AppLang;
  onClose: () => void;
}

interface TourStep {
  id: string;
  titleEn: string;
  titleAm: string;
  bodyEn: string;
  bodyAm: string;
  positionClass: string;
  icon: "search" | "modes" | "spots" | "pin" | "chat" | "profile";
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "search",
    titleEn: "Search Routes & Switch Cities",
    titleAm: "መንገድ ይፈልጉ እና ከተማ ይቀይሩ",
    bodyEn:
      "Pick any of 21 Ethiopian cities, search corridors like Bole → Piassa, or tap the GPS icon to jump to your location.",
    bodyAm:
      "ከ21 የኢትዮጵያ ከተሞች ይምረጡ፣ መስመሮችን ይፈልጉ ወይም ወደ አካባቢዎ ለመዝለል GPS ይንኩ።",
    positionClass: "md:left-4 md:top-[70px] md:right-auto md:bottom-auto",
    icon: "search",
  },
  {
    id: "modes",
    titleEn: "Filter by Transport Mode",
    titleAm: "በትራንስፖርት አይነት ያጣሩ",
    bodyEn:
      "Tap Minibus, Anbessa, Sheger, Bajaj, Lada, Light Rail, RIDE, Feres, Yango, or Live Alerts to filter spots on the map.",
    bodyAm:
      "ሚኒባስ፣ አንበሳ፣ ሸገር፣ ባጃጅ፣ ላዳ፣ ቀላል ባቡር፣ ራይድ ወይም የቀጥታ ማንቂያዎችን ለማጣራት ይንኩ።",
    positionClass: "md:left-4 md:top-[148px] md:right-auto md:bottom-auto",
    icon: "modes",
  },
  {
    id: "spots",
    titleEn: "Nearby Boarding Spots",
    titleAm: "በአቅራቢያ ያሉ መሳፈሪያዎች",
    bodyEn:
      "Browse commuter-verified stops, ETB fares, and queue status. Open any spot to confirm, flag, or follow that route.",
    bodyAm:
      "በተጓዦች የተረጋገጡ መሳፈሪያዎችን፣ ታሪፎችን እና የሰልፍ ሁኔታን ይመልከቱ።",
    positionClass: "md:left-[436px] md:top-[190px] md:right-auto md:bottom-auto",
    icon: "spots",
  },
  {
    id: "pin",
    titleEn: "Pin a Spot or Live Alert",
    titleAm: "ቦታ ወይም የቀጥታ ማንቂያ ያስቀምጡ",
    bodyEn:
      "Click anywhere on the map or tap + Pin Spot to share a boarding stop or report a 90-minute live alert (No Taxis, Fare Surge, Roadblock).",
    bodyAm:
      "ቦታ ለማስቀመጥ ካርታው ላይ ይንኩ ወይም + Pin Spot ን ይጫኑ።",
    positionClass: "md:right-6 md:bottom-24 md:left-auto md:top-auto",
    icon: "pin",
  },
  {
    id: "chat",
    titleEn: "City Chat",
    titleAm: "የከተማ ውይይት",
    bodyEn:
      "Open Chat to message commuters in your active city, reply to updates, @mention people you follow, or share pins and locations.",
    bodyAm:
      "በከተማዎ ውስጥ ካሉ ተጓዦች ጋር ለመወያየት፣ መልስ ለመስጠት እና ቦታ ለማጋራት Chat ይክፈቱ።",
    positionClass: "md:right-28 md:top-[70px] md:left-auto md:bottom-auto",
    icon: "chat",
  },
  {
    id: "profile",
    titleEn: "Profile, Theme & 1-Year Pro",
    titleAm: "መገለጫ፣ ገጽታ እና 1-ዓመት ፕሮ",
    bodyEn:
      "Check your Trust Score, switch Light/Dark theme or English/Amharic, and view your 14-day free chat trial or 1-Year Pro.",
    bodyAm:
      "የታማኝነት ነጥብዎን፣ የጨለማ/ብርሃን ገጽታን እና የ14-ቀን ነጻ ሙከራ ወይም ፕሮ ሁኔታን ይመልከቱ።",
    positionClass: "md:right-4 md:top-[70px] md:left-auto md:bottom-auto",
    icon: "profile",
  },
];

function StepIcon({ icon }: { icon: TourStep["icon"] }) {
  switch (icon) {
    case "search":
      return <Search className="h-4 w-4 text-[#3B82F6]" />;
    case "modes":
      return <Layers className="h-4 w-4 text-[#3B82F6]" />;
    case "spots":
      return <Compass className="h-4 w-4 text-[#3B82F6]" />;
    case "pin":
      return <MapPin className="h-4 w-4 text-[#3B82F6]" />;
    case "chat":
      return <MessageSquare className="h-4 w-4 text-[#3B82F6]" />;
    case "profile":
      return <User className="h-4 w-4 text-[#3B82F6]" />;
  }
}

export function FeatureTourOverlay({
  open,
  lang,
  onClose,
}: FeatureTourOverlayProps) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (open) setStepIndex(0);
  }, [open]);

  if (!open) return null;

  const isAm = lang === "am";
  const step = TOUR_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAm ? "የባህሪያት መመሪያ" : "Feature guide"}
      className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center p-3 md:block"
    >
      {/* Subtle click-away backdrop */}
      <div
        onClick={onClose}
        className="pointer-events-auto fixed inset-0 bg-black/25 backdrop-blur-[1px]"
      />

      <div
        className={`pointer-events-auto relative z-10 w-full max-w-sm rounded-2xl border border-[#3B82F6]/35 bg-[var(--bg-surface)] p-4 shadow-2xl md:fixed ${step.positionClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#3B82F6]/15">
              <StepIcon icon={step.icon} />
            </span>
            <div>
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#3B82F6]">
                <HelpCircle className="h-3 w-3" />
                <span>
                  {isAm ? "መመሪያ" : "Quick Guide"} • {stepIndex + 1}/
                  {TOUR_STEPS.length}
                </span>
              </div>
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                {isAm ? step.titleAm : step.titleEn}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAm ? "ዝለል" : "Skip"}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          {isAm ? step.bodyAm : step.bodyEn}
        </p>

        {/* Progress dots */}
        <div className="mt-3 flex items-center gap-1.5">
          {TOUR_STEPS.map((s, idx) => (
            <span
              key={s.id}
              className={`h-1.5 rounded-full transition-all ${
                idx === stepIndex
                  ? "w-5 bg-[#3B82F6]"
                  : "w-1.5 bg-[var(--border-hairline)]"
              }`}
            />
          ))}
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
          >
            {isAm ? "ዝለል" : "Skip"}
          </button>

          <div className="flex items-center gap-1.5">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>{isAm ? "ተመለስ" : "Back"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  setStepIndex((i) => i + 1);
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1D4ED8]"
            >
              <span>
                {isLast ? (isAm ? "ጨርስ" : "Done") : isAm ? "ቀጣይ" : "Next"}
              </span>
              {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
