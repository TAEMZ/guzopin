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

type PointerSide = "top-left" | "left" | "bottom-right" | "top-right";

interface TourStep {
  id: string;
  titleEn: string;
  titleAm: string;
  bodyEn: string;
  bodyAm: string;
  positionClass: string;
  pointer: PointerSide;
  icon: "search" | "modes" | "spots" | "pin" | "chat" | "profile";
  sceneImage?: string;
  vehicles?: string[];
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "search",
    titleEn: "Search Routes & Switch Cities",
    titleAm: "መንገድ ይፈልጉ እና ከተማ ይቀይሩ",
    bodyEn:
      "Pick any of 21 Ethiopian cities, search corridors like Bole to Piassa, or tap GPS to jump straight to your location.",
    bodyAm:
      "ከ21 የኢትዮጵያ ከተሞች ይምረጡ፣ መስመሮችን ይፈልጉ ወይም ወደ አካባቢዎ ለመዝለል GPS ይንኩ።",
    positionClass: "md:left-5 md:top-[72px] md:right-auto md:bottom-auto",
    pointer: "top-left",
    icon: "search",
    sceneImage: "/images/onboarding/page1.jpg",
  },
  {
    id: "modes",
    titleEn: "Filter by Transport Mode",
    titleAm: "በትራንስፖርት አይነት ያጣሩ",
    bodyEn:
      "Tap Minibus, Anbessa, Sheger, Bajaj, Lada, Light Rail, RIDE, Feres, Yango, or Live Alerts to filter spots on the map.",
    bodyAm:
      "ሚኒባስ፣ አንበሳ፣ ሸገር፣ ባጃጅ፣ ላዳ፣ ቀላል ባቡር፣ ራይድ ወይም የቀጥታ ማንቂያዎችን ለማጣራት ይንኩ።",
    positionClass: "md:left-5 md:top-[152px] md:right-auto md:bottom-auto",
    pointer: "top-left",
    icon: "modes",
    vehicles: [
      "/icons/transport/minibus.png",
      "/icons/transport/bajaj.png",
      "/icons/transport/anbessa_bus.png",
    ],
  },
  {
    id: "spots",
    titleEn: "Nearby Boarding Spots",
    titleAm: "በአቅራቢያ ያሉ መሳፈሪያዎች",
    bodyEn:
      "Browse commuter-verified stops, ETB fares, and queue status. Tap any spot to confirm, flag, or follow that route.",
    bodyAm:
      "በተጓዦች የተረጋገጡ መሳፈሪያዎችን፣ ታሪፎችን እና የሰልፍ ሁኔታን ይመልከቱ።",
    positionClass: "md:left-[444px] md:top-[196px] md:right-auto md:bottom-auto",
    pointer: "left",
    icon: "spots",
    vehicles: [
      "/icons/transport/sheger_bus.png",
      "/icons/transport/light_rail.png",
    ],
  },
  {
    id: "pin",
    titleEn: "Pin a Spot or Live Alert",
    titleAm: "ቦታ ወይም የቀጥታ ማንቂያ ያስቀምጡ",
    bodyEn:
      "Click anywhere on the map or tap + Pin Spot to share a boarding stop or report a 90-minute live alert like No Taxis or Fare Surge.",
    bodyAm:
      "ቦታ ለማስቀመጥ ካርታው ላይ ይንኩ ወይም + Pin Spot ን ይጫኑ።",
    positionClass: "md:right-7 md:bottom-24 md:left-auto md:top-auto",
    pointer: "bottom-right",
    icon: "pin",
    vehicles: [
      "/icons/transport/bajaj.png",
      "/icons/transport/ride.png",
    ],
  },
  {
    id: "chat",
    titleEn: "City Chat",
    titleAm: "የከተማ ውይይት",
    bodyEn:
      "Open Chat to message commuters in your active city, reply to updates, @mention followed users, or share pins and locations.",
    bodyAm:
      "በከተማዎ ውስጥ ካሉ ተጓዦች ጋር ለመወያየት፣ መልስ ለመስጠት እና ቦታ ለማጋራት Chat ይክፈቱ።",
    positionClass: "md:right-36 md:top-[72px] md:left-auto md:bottom-auto",
    pointer: "top-right",
    icon: "chat",
    sceneImage: "/images/onboarding/page2.jpg",
  },
  {
    id: "profile",
    titleEn: "Profile, Theme & 1-Year Pro",
    titleAm: "መገለጫ፣ ገጽታ እና 1-ዓመት ፕሮ",
    bodyEn:
      "Check your Trust Score, switch Light or Dark theme, pick English or Amharic, and manage your 14-day free trial or 1-Year Pro.",
    bodyAm:
      "የታማኝነት ነጥብዎን፣ የጨለማ/ብርሃን ገጽታን እና የ14-ቀን ነጻ ሙከራ ወይም ፕሮ ሁኔታን ይመልከቱ።",
    positionClass: "md:right-5 md:top-[72px] md:left-auto md:bottom-auto",
    pointer: "top-right",
    icon: "profile",
    vehicles: [
      "/icons/transport/feres.png",
      "/icons/transport/yango.png",
    ],
  },
];

function StepIcon({ icon }: { icon: TourStep["icon"] }) {
  switch (icon) {
    case "search":
      return <Search className="h-3.5 w-3.5 text-[#2563EB]" />;
    case "modes":
      return <Layers className="h-3.5 w-3.5 text-[#2563EB]" />;
    case "spots":
      return <Compass className="h-3.5 w-3.5 text-[#2563EB]" />;
    case "pin":
      return <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />;
    case "chat":
      return <MessageSquare className="h-3.5 w-3.5 text-[#2563EB]" />;
    case "profile":
      return <User className="h-3.5 w-3.5 text-[#2563EB]" />;
  }
}

function getCornerRadiusClass(pointer: PointerSide): string {
  switch (pointer) {
    case "top-left":
      return "rounded-2xl md:rounded-tl-[4px]";
    case "left":
      return "rounded-2xl md:rounded-tl-[4px]";
    case "bottom-right":
      return "rounded-2xl md:rounded-br-[4px]";
    case "top-right":
      return "rounded-2xl md:rounded-tr-[4px]";
  }
}

function getBeakClass(pointer: PointerSide): string {
  switch (pointer) {
    case "top-left":
      return "hidden md:block -top-[7px] left-6 border-l border-t";
    case "left":
      return "hidden md:block top-7 -left-[7px] border-l border-b";
    case "bottom-right":
      return "hidden md:block -bottom-[7px] right-7 border-r border-b";
    case "top-right":
      return "hidden md:block -top-[7px] right-6 border-r border-t";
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
      <div
        onClick={onClose}
        className="pointer-events-auto fixed inset-0 bg-black/30 backdrop-blur-[1.5px]"
      />

      <div
        className={`pointer-events-auto relative z-10 w-full max-w-[350px] border border-[#3B82F6]/35 bg-[var(--bg-surface)] shadow-[0_24px_48px_-12px_rgba(15,23,42,0.45)] md:fixed ${getCornerRadiusClass(step.pointer)} ${step.positionClass}`}
      >
        {/* Pointy directional beak on desktop */}
        <span
          aria-hidden="true"
          className={`absolute h-3.5 w-3.5 rotate-45 border-[#3B82F6]/35 bg-[var(--bg-surface)] ${getBeakClass(step.pointer)}`}
        />

        {/* Tactile 3D clay-toy visual header */}
        <div className="relative h-28 overflow-hidden rounded-t-[14px] border-b border-[var(--border-hairline)] bg-gradient-to-br from-[#EFF6FF] via-[#DBEAFE]/75 to-[#F8FAFC] dark:from-[#0F1B33] dark:via-[#162645] dark:to-[#111827]">
          {step.sceneImage ? (
            <img
              src={step.sceneImage}
              alt=""
              className="h-full w-full object-cover object-center opacity-95"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center gap-3 px-4">
              {(step.vehicles ?? []).map((src, idx) => (
                <div
                  key={src}
                  className={`flex items-center justify-center rounded-2xl border border-white/60 bg-white/75 p-2 shadow-[0_10px_24px_-8px_rgba(37,99,235,0.3)] backdrop-blur-md dark:border-slate-700/70 dark:bg-slate-800/80 ${
                    idx === 1 ? "scale-105" : ""
                  }`}
                >
                  <img
                    src={src}
                    alt=""
                    className="h-14 w-20 object-contain drop-shadow-md"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Top pill badge + close */}
          <div className="absolute inset-x-3 top-2.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/90 px-2.5 py-1 text-[10.5px] font-extrabold text-[#1E3A8A] shadow-sm backdrop-blur-md">
              <HelpCircle className="h-3 w-3 text-[#2563EB]" />
              <span>
                {isAm ? "መመሪያ" : "Quick Guide"} {stepIndex + 1} /{" "}
                {TOUR_STEPS.length}
              </span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={isAm ? "ዝለል" : "Skip"}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/70 bg-white/90 text-slate-600 shadow-sm backdrop-blur-md hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#3B82F6]/15">
              <StepIcon icon={step.icon} />
            </span>
            <h3 className="text-sm font-extrabold tracking-tight text-[var(--text-primary)]">
              {isAm ? step.titleAm : step.titleEn}
            </h3>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            {isAm ? step.bodyAm : step.bodyEn}
          </p>

          {/* Progress dots */}
          <div className="mt-3 flex items-center gap-1.5">
            {TOUR_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? "w-6 bg-[#2563EB]"
                    : "w-1.5 bg-[var(--border-hairline)]"
                }`}
              />
            ))}
          </div>

          <div className="mt-3.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
            >
              {isAm ? "ዝለል" : "Skip"}
            </button>

            <div className="flex items-center gap-1.5">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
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
                className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#3B82F6] px-4 py-1.5 text-xs font-bold text-white shadow-md shadow-blue-500/25 hover:opacity-95"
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
    </div>
  );
}
