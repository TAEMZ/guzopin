"use client";

import {
  ArrowLeft,
  AtSign,
  Check,
  Crown,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  Phone,
  Reply,
  ShieldCheck,
} from "lucide-react";
import type { AppLang } from "@/lib/types";

interface ProBenefitsModalProps {
  open: boolean;
  lang: AppLang;
  mode: "preview" | "checkout";
  phoneNumber?: string;
  onChangePhoneNumber?: (value: string) => void;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

export function ProBenefitsModal({
  open,
  lang,
  mode,
  phoneNumber = "0900123456",
  onChangePhoneNumber,
  busy = false,
  error = null,
  onConfirm,
  onClose,
}: ProBenefitsModalProps) {
  if (!open) return null;

  const isAm = lang === "am";

  const perks = [
    {
      icon: MessageSquare,
      title: isAm
        ? "የ1 ዓመት የከተማ ውይይት (Slack/Telegram)"
        : "1-Year Slack & Telegram City Chat",
      desc: isAm
        ? "ፎቶዎችን እና የመንገድ ሁኔታዎችን ያለ ገደብ ያጋሩ"
        : "Full year of city-wide transit chat with photo & image uploads",
    },
    {
      icon: AtSign,
      title: isAm ? "ተከታዮችን @mention ያድርጉ" : "Followed @mentions",
      desc: isAm
        ? "የሚከተሏቸውን ተጓዦች በቀጥታ ይጥቀሱ"
        : "Tag commuters you follow directly inside live city threads",
    },
    {
      icon: Reply,
      title: isAm ? "Telegram-style መልሶች" : "Telegram-Style Replies",
      desc: isAm
        ? "ለማንኛውም መልእክት በቀጥታ መልስ ይስጡ"
        : "Quote and reply to specific route updates cleanly",
    },
    {
      icon: MapPin,
      title: isAm
        ? "ቀጥታ ቦታ እና ፒን ማጋራት"
        : "Location & Pin Sharing in Chat",
      desc: isAm
        ? "ያሉበትን ቦታ ወይም የታክሲ ፒን በአንድ ንክኪ ያጋሩ"
        : "Drop your live GPS spot or any transit pin straight into chat",
    },
    {
      icon: ImageIcon,
      title: isAm ? "የመንገድ ፎቶ ማጋራት" : "Image Uploads in City Chat",
      desc: isAm
        ? "የሰልፍ ወይም የታክሲ ፌርማታ ፎቶዎችን ያጋሩ"
        : "Share queue photos and stop landmarks directly with commuters",
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAm ? "የ1 ዓመት ፕሮ ጥቅሞች" : "1-Year Pro Features"}
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/50 p-0 md:items-center md:p-4"
    >
      <div className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#E2E8F0] bg-white text-[#14191F] md:max-w-md md:rounded-3xl">
        {/* Top bright sky-blue header */}
        <div className="border-b border-[#E2E8F0] bg-[#F0F9FF] px-5 pb-4 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-white">
                <Crown className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold tracking-tight text-[#14191F]">
                    {isAm ? "1-Year Pro" : "1-Year Pro Features"}
                  </h2>
                  <span className="rounded-full bg-[#2563EB] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    Premium
                  </span>
                </div>
                <p className="mt-0.5 tabular-nums text-xs font-semibold text-[#0284C7]">
                  199 ETB / {isAm ? "ዓመት" : "year"} · Chapa Testnet
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isAm ? "ተመለስ" : "Back"}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#14191F] transition-colors hover:bg-[#F1F5F9]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isAm ? "ተመለስ" : "Back"}</span>
            </button>
          </div>

          {/* Highlighted Trust Boost pill */}
          <div className="mt-3.5 flex items-center justify-between rounded-2xl border border-[#BAE6FD] bg-white px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#15803D]" />
              <span className="text-xs font-bold text-[#14191F]">
                {isAm ? "የፕሪሚየም እምነት ደረጃ" : "Premium Trust Status"}
              </span>
            </div>
            <span className="tabular-nums rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-extrabold text-[#15803D]">
              +25 Trust Boost
            </span>
          </div>
        </div>

        {/* Perks list */}
        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          {perks.map((perk) => {
            const Icon = perk.icon;
            return (
              <div
                key={perk.title}
                className="flex items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5"
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#14191F]">
                    {perk.title}
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-[#475569]">
                    {perk.desc}
                  </div>
                </div>
                <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
              </div>
            );
          })}

          {mode === "checkout" && onChangePhoneNumber && (
            <div className="pt-1">
              <label
                htmlFor="pro-benefits-phone"
                className="block text-xs font-bold text-[#14191F]"
              >
                {isAm
                  ? "የኢትዮጵያ ስልክ ቁጥር (Chapa Testnet)"
                  : "Ethiopian Mobile Number (Chapa Testnet)"}
              </label>
              <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-3 focus-within:border-[#2563EB]">
                <Phone className="h-4 w-4 shrink-0 text-[#64748B]" />
                <input
                  id="pro-benefits-phone"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => onChangePhoneNumber(e.target.value)}
                  placeholder="0900123456"
                  className="w-full bg-transparent py-2.5 tabular-nums text-sm font-medium text-[#14191F] placeholder:text-[#94A3B8] focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#64748B]">
                {isAm
                  ? "ለሙከራ ክፍያ ነባሪው 0900123456 ነው (አማራጭ)"
                  : "Defaults to Chapa Testnet number 0900123456 (optional 09xxxxxxxx)"}
              </p>
            </div>
          )}

          {error && (
            <p className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9]"
          >
            {isAm ? "ተመለስ" : "Back"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="flex-1 rounded-full bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
          >
            {busy
              ? isAm
                ? "በማስኬድ ላይ..."
                : "Starting checkout..."
              : mode === "preview"
                ? isAm
                  ? "1-Year Pro ምረጥ (199 ETB)"
                  : "Continue with 1-Year Pro"
                : isAm
                  ? "ወደ Chapa ክፍያ ቀጥል (199 ETB)"
                  : "Continue to Chapa Checkout (199 ETB)"}
          </button>
        </div>
      </div>
    </div>
  );
}
