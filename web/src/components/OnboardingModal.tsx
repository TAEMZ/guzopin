"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  Phone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  AppLang,
  CityDTO,
  SubscriptionCheckoutResponse,
  UserPlan,
} from "@/lib/types";
import {
  quickAuth,
  startProCheckout,
  verifyProSubscription,
} from "@/lib/api";
import { getStrings } from "@/lib/i18n";
import type { StoredAuth } from "@/lib/ui-helpers";
import { ProBenefitsModal } from "./ProBenefitsModal";

interface OnboardingModalProps {
  open: boolean;
  lang: AppLang;
  auth: StoredAuth | null;
  activeCity: CityDTO;
  gpsCoords?: [number, number] | null;
  onClose: () => void;
  onAuthSuccess: (auth: StoredAuth) => void;
  onShowToast?: (message: string, kind?: "info" | "error") => void;
}

export function OnboardingModal({
  open,
  lang,
  auth,
  activeCity,
  gpsCoords,
  onClose,
  onAuthSuccess,
  onShowToast,
}: OnboardingModalProps) {
  const t = getStrings(lang);
  const isAm = lang === "am";

  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [selectedPlan, setSelectedPlan] = useState<UserPlan>("free");
  const [proPreviewOpen, setProPreviewOpen] = useState(false);

  // Step 4 form state
  const [username, setUsername] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("0900123456");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Inline Chapa checkout step inside Step 4 when Pro is chosen
  const [checkoutData, setCheckoutData] =
    useState<SubscriptionCheckoutResponse | null>(null);
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [activeAuthSnapshot, setActiveAuthSnapshot] =
    useState<StoredAuth | null>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCheckoutData(null);
    setVerifying(false);
    if (auth) {
      setUsername(auth.username);
      setActiveToken(auth.deviceToken);
      setActiveAuthSnapshot(auth);
    } else {
      setUsername("");
      setActiveToken(null);
      setActiveAuthSnapshot(null);
    }
  }, [open, auth]);

  if (!open) return null;

  const resetAndClose = () => {
    setStep(0);
    setSelectedPlan("free");
    setProPreviewOpen(false);
    setError(null);
    setCheckoutData(null);
    onClose();
  };

  // Skip on any step routes straight to Free, marks onboarding done, and enters map
  const handleSkipToFree = () => {
    resetAndClose();
  };

  const ensureAuthenticated = async (): Promise<{
    token: string;
    stored: StoredAuth;
  }> => {
    const cleaned = username.trim().replace(/^@+/, "").toLowerCase();
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleaned)) {
      throw new Error(t.errInvalidUsername);
    }

    // If user is already signed in with this exact handle, reuse their session
    if (auth && auth.username.toLowerCase() === cleaned && auth.deviceToken) {
      return { token: auth.deviceToken, stored: auth };
    }

    const trimmedPass = passphrase.trim();
    if (trimmedPass.length > 0 && trimmedPass.length < 4) {
      throw new Error(t.passphraseMinLen);
    }

    const generatedToken =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? `${crypto.randomUUID()}-${crypto.randomUUID()}`
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const res = await quickAuth({
      username: cleaned,
      ...(trimmedPass.length >= 4 ? { passphrase: trimmedPass } : {}),
      displayName: cleaned,
      city: activeCity.name,
      deviceToken: generatedToken,
      lat: gpsCoords?.[0],
      lng: gpsCoords?.[1],
      preferredLang: lang,
    });

    const nextAuth: StoredAuth = {
      username: res.user.username,
      displayName: res.user.displayName,
      city: res.user.city,
      preferredLang: res.user.preferredLang ?? lang,
      deviceToken: res.deviceToken || generatedToken,
      trustScore: res.user.trustScore,
      tier: res.user.tier,
      plan: res.user.plan,
      trialEndsAt: res.user.trialEndsAt,
      proExpiresAt: res.user.proExpiresAt ?? null,
      chatUnlocked: res.user.chatUnlocked,
      points: res.user.points,
    };

    onAuthSuccess(nextAuth);
    return { token: nextAuth.deviceToken, stored: nextAuth };
  };

  const handleStep4Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const { token, stored } = await ensureAuthenticated();
      setActiveToken(token);
      setActiveAuthSnapshot(stored);

      if (selectedPlan === "free") {
        onShowToast?.(
          isAm
            ? `እንኳን ደህና መጡ @${stored.username} — የ14 ቀን ነጻ ሙከራ ተጀምሯል`
            : `Welcome @${stored.username} — 14-day chat trial active`
        );
        resetAndClose();
        return;
      }

      // Pro selected: validate optional Ethiopian phone if provided
      const trimmedPhone = phoneNumber.trim();
      if (trimmedPhone.length > 0 && !/^0[79]\d{8}$/.test(trimmedPhone)) {
        throw new Error(
          isAm
            ? "እባክዎ ትክክለኛ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (09xxxxxxxx)"
            : "Enter a valid 10-digit Ethiopian mobile number (09xxxxxxxx)"
        );
      }

      const checkout = await startProCheckout(
        token,
        trimmedPhone || undefined
      );
      if (checkout.mode === "chapa_testnet" && checkout.checkoutUrl) {
        resetAndClose();
        window.location.href = checkout.checkoutUrl;
        return;
      }
      setCheckoutData(checkout);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errClaimUsername);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyProCheckout = async () => {
    if (!checkoutData) return;
    setError(null);
    setVerifying(true);
    try {
      const token = activeToken ?? auth?.deviceToken ?? null;
      const res = await verifyProSubscription(checkoutData.txRef, token);
      if (res.verified && res.user) {
        const baseAuth = activeAuthSnapshot ?? auth;
        if (baseAuth && token) {
          const updated: StoredAuth = {
            ...baseAuth,
            trustScore: res.user.trustScore,
            tier: res.user.tier,
            plan: res.user.plan,
            trialEndsAt: res.user.trialEndsAt,
            proExpiresAt: res.user.proExpiresAt ?? null,
            chatUnlocked: res.user.chatUnlocked,
            points: res.user.points,
          };
          onAuthSuccess(updated);
        }
        onShowToast?.(t.chapaSuccessToast);
        resetAndClose();
      } else {
        setError(t.chapaErrorToast);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.chapaErrorToast);
    } finally {
      setVerifying(false);
    }
  };

  const renderDots = () => (
    <div className="flex items-center gap-1.5" aria-label="Onboarding progress">
      {[0, 1, 2, 3].map((idx) => (
        <button
          key={idx}
          type="button"
          aria-label={`Step ${idx + 1}`}
          onClick={() => {
            if (!checkoutData) setStep(idx as 0 | 1 | 2 | 3);
          }}
          className={`h-2 rounded-full transition-all ${
            step === idx
              ? "w-7 bg-[#2563EB]"
              : idx < step
                ? "w-2.5 bg-[#7DD3FC]"
                : "w-2.5 bg-[#E2E8F0]"
          }`}
        />
      ))}
    </div>
  );

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.appName}
        className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 md:items-center md:p-4"
      >
        <div className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#E2E8F0] bg-white text-[#14191F] md:max-w-md md:rounded-3xl">
          {/* STEP 1: Full-bleed page1.jpg + bottom white fade */}
          {step === 0 && (
            <>
              <div className="relative h-64 w-full shrink-0 overflow-hidden bg-[#E0F2FE] sm:h-72">
                <img
                  src="/images/onboarding/page1.jpg"
                  alt="Addis Ababa commuters and minibus taxis"
                  className="h-full w-full object-cover object-center"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-white via-white/80 to-transparent" />
                <button
                  type="button"
                  onClick={handleSkipToFree}
                  className="absolute right-4 top-4 rounded-full border border-white/70 bg-white/90 px-3.5 py-1.5 text-xs font-bold text-[#14191F] backdrop-blur-sm hover:bg-white"
                >
                  {t.onboardingSkip}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 pb-4 pt-2">
                <h2 className="text-2xl font-extrabold tracking-tight text-[#14191F]">
                  {isAm ? (
                    <>
                      ጉዞዎን በ<span className="text-[#2563EB]">ቀላሉ</span> ያድርጉ
                    </>
                  ) : (
                    <>
                      Get Around with{" "}
                      <span className="text-[#2563EB]">Ease</span>
                    </>
                  )}
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
                  {isAm
                    ? "በአዲስ አበባ እና በኢትዮጵያ ከተሞች የታክሲ መነሻዎችን፣ ትክክለኛ የETB ታሪፍ እና የሰልፍ ሁኔታን በቀጥታ ይመልከቱ።"
                    : "Find live minibus stops, verified ETB fares, and real-time queue status across Addis Ababa and Ethiopian cities."}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="rounded-full border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-1 text-xs font-semibold text-[#0284C7]">
                    {isAm ? "ቀጥታ የታክሲ ፒኖች" : "Live Taxi Pins"}
                  </span>
                  <span className="rounded-full border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-1 text-xs font-semibold text-[#0284C7]">
                    {isAm ? "የETB ታሪፍ ግምት" : "ETB Fare Estimates"}
                  </span>
                  <span className="rounded-full border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-1 text-xs font-semibold text-[#0284C7]">
                    {isAm ? "የሰልፍ መለኪያ" : "Queue Meter"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-white px-6 py-4">
                {renderDots()}
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                >
                  <span>{t.onboardingNext}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          {/* STEP 2: Full-bleed page2.jpg + bottom white fade */}
          {step === 1 && (
            <>
              <div className="relative h-64 w-full shrink-0 overflow-hidden bg-[#E0F2FE] sm:h-72">
                <img
                  src="/images/onboarding/page2.jpg"
                  alt="Addis Ababa live transit routes and community trust"
                  className="h-full w-full object-cover object-center"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-white via-white/80 to-transparent" />
                <button
                  type="button"
                  onClick={handleSkipToFree}
                  className="absolute right-4 top-4 rounded-full border border-white/70 bg-white/90 px-3.5 py-1.5 text-xs font-bold text-[#14191F] backdrop-blur-sm hover:bg-white"
                >
                  {t.onboardingSkip}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 pb-4 pt-2">
                <h2 className="text-2xl font-extrabold tracking-tight text-[#14191F]">
                  {isAm ? (
                    <>
                      ቀጥታ መንገዶች እና{" "}
                      <span className="text-[#2563EB]">እምነት</span>
                    </>
                  ) : (
                    <>
                      Live Routes &{" "}
                      <span className="text-[#2563EB]">Trust</span>
                    </>
                  )}
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
                  {isAm
                    ? "በማገናኛ ጣቢያዎች (Megenagna, Piassa, Mexico) ባለ 2-ደረጃ መንገዶችን ያግኙ፤ በተጓዦች የተረጋገጡ መረጃዎችን ይከተሉ።"
                    : "Discover 2-leg hub transfers automatically and follow trusted commuters whose route confirmations keep the map accurate."}
                </p>

                <div className="mt-4 flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#14191F]">
                    <ShieldCheck className="h-4 w-4 text-[#15803D]" />
                    <span>
                      {isAm
                        ? "በማህበረሰብ የተረጋገጡ ፒኖች"
                        : "Community-Verified Pins"}
                    </span>
                  </div>
                  <span className="tabular-nums font-bold text-[#2563EB]">
                    2-Leg Transfers
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-white px-6 py-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(0)}
                    aria-label={t.onboardingBack}
                    className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] p-2 text-[#475569] hover:text-[#14191F]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {renderDots()}
                </div>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                >
                  <span>{t.onboardingNext}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          {/* STEP 3: Both Subscription Cards Fully Clickable */}
          {step === 2 && (
            <>
              <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-[#14191F]">
                    {isAm ? "የጉዞ እቅድዎን ይምረጡ" : "Choose Your Plan"}
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {isAm
                      ? "ለመምረጥ ካርዱን ይንኩ"
                      : "Tap a plan card to select"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSkipToFree}
                  className="rounded-full border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#475569] hover:text-[#14191F]"
                >
                  {t.onboardingSkip}
                </button>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto px-6 py-5">
                {/* Free Card — Entire card clickable */}
                <button
                  type="button"
                  onClick={() => setSelectedPlan("free")}
                  aria-pressed={selectedPlan === "free"}
                  className={`w-full rounded-2xl p-4 text-left transition-colors ${
                    selectedPlan === "free"
                      ? "border-2 border-[#2563EB] bg-[#EFF6FF]/70"
                      : "border border-[#E2E8F0] bg-white hover:border-[#93C5FD]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                          selectedPlan === "free"
                            ? "border-[#2563EB] bg-[#2563EB] text-white"
                            : "border-[#CBD5E1] bg-white"
                        }`}
                      >
                        {selectedPlan === "free" && (
                          <Check className="h-3 w-3" />
                        )}
                      </span>
                      <span className="text-sm font-extrabold text-[#14191F]">
                        Free · 14-Day Chat Trial
                      </span>
                    </div>
                    <span className="tabular-nums text-xs font-extrabold text-[#475569]">
                      0 ETB
                    </span>
                  </div>

                  <ul className="mt-3 space-y-1.5 pl-7 text-xs text-[#475569]">
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                      <span>{t.planFreeFeature1}</span>
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                      <span>{t.planFreeFeature2}</span>
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                      <span>{t.planFreeFeature3}</span>
                    </li>
                  </ul>
                </button>

                {/* 1-Year Pro Card — Entire card clickable, opens Pro Features preview */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlan("pro");
                    setProPreviewOpen(true);
                  }}
                  aria-pressed={selectedPlan === "pro"}
                  className={`w-full rounded-2xl p-4 text-left transition-colors ${
                    selectedPlan === "pro"
                      ? "border-2 border-[#2563EB] bg-[#EFF6FF]"
                      : "border border-[#BAE6FD] bg-[#F0F9FF]/70 hover:border-[#3B82F6]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                          selectedPlan === "pro"
                            ? "border-[#2563EB] bg-[#2563EB] text-white"
                            : "border-[#93C5FD] bg-white"
                        }`}
                      >
                        {selectedPlan === "pro" ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Crown className="h-3 w-3 text-[#2563EB]" />
                        )}
                      </span>
                      <span className="text-sm font-extrabold text-[#14191F]">
                        1-Year Pro
                      </span>
                      <span className="rounded-full bg-[#2563EB] px-2 py-0.5 text-[10px] font-bold text-white">
                        +25 Trust
                      </span>
                    </div>
                    <span className="tabular-nums text-sm font-black text-[#2563EB]">
                      199 ETB/yr
                    </span>
                  </div>

                  <ul className="mt-3 space-y-1.5 pl-7 text-xs text-[#1E293B]">
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                      <span>
                        1-Year Slack/Telegram City Chat with images & replies
                      </span>
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                      <span>
                        Followed @mentions, live location & pin sharing
                      </span>
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                      <span className="font-semibold text-[#15803D]">
                        Premium trust status +25 Trust Boost
                      </span>
                    </li>
                  </ul>

                  <div className="mt-2.5 pl-7 text-[11px] font-bold text-[#2563EB]">
                    {isAm
                      ? "ሁሉንም የPro ጥቅሞች ለማየት ይንኩ"
                      : "Tap card to preview all 1-Year Pro features"}
                  </div>
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-white px-6 py-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    aria-label={t.onboardingBack}
                    className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] p-2 text-[#475569] hover:text-[#14191F]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {renderDots()}
                </div>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                >
                  <span>
                    {selectedPlan === "pro"
                      ? isAm
                        ? "በPro ቀጥል"
                        : "Continue with Pro"
                      : isAm
                        ? "በFree ቀጥል"
                        : "Continue with Free"}
                  </span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          {/* STEP 4: Account Setup after choosing Free or Pro */}
          {step === 3 && (
            <>
              <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-[#14191F]">
                    {checkoutData
                      ? t.chapaSimTitle
                      : isAm
                        ? "መለያዎን ያዘጋጁ"
                        : "Set Up Your Handle"}
                  </h2>
                  <div className="mt-0.5 flex items-center gap-2 text-xs">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-bold ${
                        selectedPlan === "pro"
                          ? "bg-[#2563EB] text-white"
                          : "bg-[#E0F2FE] text-[#0284C7]"
                      }`}
                    >
                      {selectedPlan === "pro"
                        ? "1-Year Pro · 199 ETB/yr"
                        : "Free · 14-Day Chat Trial"}
                    </span>
                    {!checkoutData && (
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="font-semibold text-[#2563EB] hover:underline"
                      >
                        {isAm ? "ቀይር" : "Change"}
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSkipToFree}
                  className="rounded-full border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#475569] hover:text-[#14191F]"
                >
                  {t.onboardingSkip}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-5">
                {checkoutData ? (
                  <div className="space-y-4">
                    <p className="text-xs leading-relaxed text-[#475569]">
                      {checkoutData.mode === "sandbox_sim"
                        ? t.chapaSimBody
                        : t.chapaTestnetBody}
                    </p>

                    <div className="space-y-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#64748B]">
                          {t.chapaAmountLabel}
                        </span>
                        <span className="tabular-nums font-extrabold text-[#2563EB]">
                          {checkoutData.amountEtb} ETB
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#64748B]">
                          {t.chapaTxRefLabel}
                        </span>
                        <span className="truncate font-mono text-[11px] font-semibold text-[#14191F]">
                          {checkoutData.txRef}
                        </span>
                      </div>
                    </div>

                    {error && (
                      <p className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
                        {error}
                      </p>
                    )}

                    <div className="space-y-2.5">
                      {checkoutData.mode === "chapa_testnet" &&
                        checkoutData.checkoutUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              window.open(
                                checkoutData.checkoutUrl,
                                "_blank",
                                "noopener,noreferrer"
                              )
                            }
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#3B82F6] bg-[#EFF6FF] px-4 py-2.5 text-xs font-bold text-[#2563EB] hover:bg-[#DBEAFE]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>{t.chapaOpenCheckoutBtn}</span>
                          </button>
                        )}

                      <button
                        type="button"
                        disabled={verifying}
                        onClick={handleVerifyProCheckout}
                        className="w-full rounded-full bg-[#2563EB] px-5 py-3 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                      >
                        {verifying
                          ? t.chapaVerifying
                          : checkoutData.mode === "sandbox_sim"
                            ? t.chapaConfirmPayBtn
                            : t.chapaVerifyBtn}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    id="onboarding-account-form"
                    onSubmit={handleStep4Submit}
                    className="space-y-3.5"
                  >
                    <div>
                      <label
                        htmlFor="onboarding-username"
                        className="block text-xs font-bold text-[#14191F]"
                      >
                        {t.usernameLabel}
                      </label>
                      <div className="mt-1 flex items-center rounded-xl border border-[#CBD5E1] bg-white px-3 focus-within:border-[#2563EB]">
                        <span className="text-sm font-bold text-[#64748B]">
                          @
                        </span>
                        <input
                          id="onboarding-username"
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="selam_addis"
                          required
                          autoFocus
                          className="w-full bg-transparent px-1.5 py-2.5 text-sm text-[#14191F] placeholder:text-[#94A3B8] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="onboarding-passphrase"
                        className="block text-xs font-bold text-[#14191F]"
                      >
                        {isAm
                          ? "የይለፍ ቃል (አማራጭ)"
                          : "Passphrase (optional)"}
                      </label>
                      <div className="mt-1 flex items-center rounded-xl border border-[#CBD5E1] bg-white px-3 focus-within:border-[#2563EB]">
                        <input
                          id="onboarding-passphrase"
                          type={showPassphrase ? "text" : "password"}
                          value={passphrase}
                          onChange={(e) => setPassphrase(e.target.value)}
                          placeholder={
                            isAm
                              ? "አማራጭ (4+ ፊደላት)"
                              : "Optional (4+ chars to protect handle)"
                          }
                          autoComplete="new-password"
                          className="w-full bg-transparent py-2.5 text-sm text-[#14191F] placeholder:text-[#94A3B8] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassphrase((v) => !v)}
                          aria-label={
                            showPassphrase
                              ? "Hide passphrase"
                              : "Show passphrase"
                          }
                          className="ml-2 rounded p-1 text-[#64748B] hover:text-[#14191F]"
                        >
                          {showPassphrase ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {selectedPlan === "pro" && (
                      <div>
                        <label
                          htmlFor="onboarding-phone"
                          className="block text-xs font-bold text-[#14191F]"
                        >
                          {isAm
                            ? "የኢትዮጵያ ስልክ ቁጥር (አማራጭ)"
                            : "Ethiopian Mobile (09xxxxxxxx, optional)"}
                        </label>
                        <div className="mt-1 flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-3 focus-within:border-[#2563EB]">
                          <Phone className="h-4 w-4 shrink-0 text-[#64748B]" />
                          <input
                            id="onboarding-phone"
                            type="tel"
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="0900123456"
                            className="w-full bg-transparent py-2.5 tabular-nums text-sm text-[#14191F] placeholder:text-[#94A3B8] focus:outline-none"
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-[#64748B]">
                          {isAm
                            ? "ነባሪ Chapa Testnet ቁጥር: 0900123456"
                            : "Defaults to Chapa Testnet 0900123456"}
                        </p>
                      </div>
                    )}

                    {error && (
                      <p className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
                        {error}
                      </p>
                    )}

                    <div className="space-y-2 pt-1">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full rounded-full bg-[#2563EB] px-5 py-3 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                      >
                        {submitting
                          ? t.savingHandle
                          : selectedPlan === "pro"
                            ? isAm
                              ? "መለያ ይያዙ እና 199 ETB ይክፈሉ"
                              : "Claim Handle & Pay 199 ETB"
                            : isAm
                              ? "ነጻ የ14 ቀን ሙከራ ጀምር"
                              : "Start Free Trial"}
                      </button>

                      {selectedPlan === "free" && (
                        <button
                          type="button"
                          onClick={handleSkipToFree}
                          className="w-full rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9]"
                        >
                          {isAm
                            ? "ለአሁን ዝለል (ፒን ሲያደርጉ ይመዝገቡ)"
                            : "Skip for now (claim when pinning)"}
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-white px-6 py-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={Boolean(checkoutData)}
                    onClick={() => setStep(2)}
                    aria-label={t.onboardingBack}
                    className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] p-2 text-[#475569] hover:text-[#14191F] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {renderDots()}
                </div>
                <span className="text-[11px] font-semibold text-[#64748B]">
                  {isAm ? "ደረጃ 4 ከ 4" : "Step 4 of 4"}
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* 1-Year Pro Features Preview Modal triggered from Step 3 */}
      <ProBenefitsModal
        open={proPreviewOpen}
        lang={lang}
        mode="preview"
        onConfirm={() => {
          setSelectedPlan("pro");
          setProPreviewOpen(false);
          setStep(3);
        }}
        onClose={() => setProPreviewOpen(false)}
      />
    </>
  );
}
