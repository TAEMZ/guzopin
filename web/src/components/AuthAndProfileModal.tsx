"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BellRing,
  Calendar,
  ChevronRight,
  Clock,
  Compass,
  Crown,
  Download,
  Eye,
  EyeOff,
  Globe,
  LogOut,
  MapPin,
  MessageSquare,
  Moon,
  Smartphone,
  Star,
  User,
  UserCheck,
  UserPlus,
} from "lucide-react";
import type {
  AppLang,
  CityDTO,
  PinDTO,
  PublicUser,
  ThemeMode,
} from "@/lib/types";
import { ETHIOPIAN_CITIES } from "@/lib/cities";
import { fetchUserProfile, quickAuth } from "@/lib/api";
import { formatPinTimestamp, getStrings } from "@/lib/i18n";
import { UserAvatar } from "./UserAvatar";
import {
  formatFareEtb,
  getTierColor,
  TRANSPORT_META,
  type StoredAuth,
} from "@/lib/ui-helpers";

interface AuthAndProfileModalProps {
  open: boolean;
  auth: StoredAuth | null;
  activeCity: CityDTO;
  gpsCoords?: [number, number] | null; // [lat, lng]
  lang: AppLang;
  theme: ThemeMode;
  useEthCalendar: boolean;
  pushSupported: boolean;
  pushPermission: string;
  canInstallPwa: boolean;
  inspectUsername?: string | null;
  currentUsername?: string | null;
  isFollowingInspected?: boolean;
  onChangeLang: (lang: AppLang) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeEthCalendar: (enabled: boolean) => void;
  onEnablePush: () => Promise<void>;
  onInstallPwa: () => Promise<void>;
  onDownloadApk: () => Promise<void>;
  onOpenChat?: () => void;
  onStartProCheckout?: () => void;
  onOpenOnboarding?: () => void;
  onSelectCity?: (city: CityDTO) => void;
  onToggleFollowUser?: (username: string) => Promise<void>;
  onSelectPin?: (pin: PinDTO) => void;
  onClose: () => void;
  onAuthSuccess: (auth: StoredAuth) => void;
  onSignOut: () => void;
}

export function AuthAndProfileModal({
  open,
  auth,
  activeCity,
  gpsCoords,
  lang,
  theme,
  useEthCalendar,
  pushSupported,
  pushPermission,
  canInstallPwa,
  inspectUsername,
  currentUsername,
  isFollowingInspected = false,
  onChangeLang,
  onChangeTheme,
  onChangeEthCalendar,
  onEnablePush,
  onInstallPwa,
  onDownloadApk,
  onOpenChat,
  onStartProCheckout,
  onOpenOnboarding,
  onSelectCity,
  onToggleFollowUser,
  onSelectPin,
  onClose,
  onAuthSuccess,
  onSignOut,
}: AuthAndProfileModalProps) {
  const t = getStrings(lang);

  const [username, setUsername] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [city, setCity] = useState(activeCity.name);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<PublicUser | null>(null);
  const [recentPins, setRecentPins] = useState<PinDTO[]>([]);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [followBusy, setFollowBusy] = useState(false);
  const [profileTab, setProfileTab] = useState<"overview" | "pins" | "stats">("overview");

  const isInspecting = Boolean(inspectUsername);

  useEffect(() => {
    setCity(activeCity.name);
  }, [activeCity.name]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setInspectError(null);
    setShowPassphrase(false);

    if (inspectUsername) {
      setProfile(null);
      setRecentPins([]);
      setInspectLoading(true);
      fetchUserProfile(inspectUsername)
        .then((res) => {
          setProfile(res.user);
          setRecentPins(res.recentPins ?? res.pins ?? []);
        })
        .catch((err) => {
          setProfile(null);
          setRecentPins([]);
          setInspectError(
            err instanceof Error
              ? err.message
              : "Could not load commuter profile."
          );
        })
        .finally(() => setInspectLoading(false));
      return;
    }

    if (auth) {
      fetchUserProfile(auth.username)
        .then((res) => {
          setProfile(res.user);
          setRecentPins(res.recentPins ?? res.pins ?? []);
        })
        .catch(() => {
          setProfile(null);
          setRecentPins([]);
        });
    } else {
      setProfile(null);
      setRecentPins([]);
    }
  }, [open, auth, inspectUsername]);

  if (!open) return null;

  const handleQuickSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = username.trim().replace(/^@+/, "").toLowerCase();
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleaned)) {
      setError(t.errInvalidUsername);
      return;
    }
    if (passphrase.trim().length < 4) {
      setError(t.passphraseMinLen);
      return;
    }

    const generatedToken =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? `${crypto.randomUUID()}-${crypto.randomUUID()}`
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    setLoading(true);
    try {
      const res = await quickAuth({
        username: cleaned,
        passphrase,
        displayName: displayName.trim() || cleaned,
        city,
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
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errClaimUsername);
    } finally {
      setLoading(false);
    }
  };

  const handleInspectFollow = async () => {
    if (!profile || !onToggleFollowUser) return;
    setFollowBusy(true);
    const wasFollowing = isFollowingInspected;
    try {
      await onToggleFollowUser(profile.username);
      setProfile((curr) =>
        curr
          ? {
              ...curr,
              followersCount: Math.max(
                0,
                (curr.followersCount ?? 0) + (wasFollowing ? -1 : 1)
              ),
            }
          : curr
      );
    } finally {
      setFollowBusy(false);
    }
  };

  const renderHeroAndStats = (
    display: string,
    handle: string,
    userCity: string,
    tier: PublicUser["tier"],
    trustScore: number,
    stats?: PublicUser["stats"]
  ) => (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 shadow-sm">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <img
          src="/icons/transport/highway_bg.jpg"
          alt=""
          className="h-full w-full object-cover opacity-25"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, var(--bg-card) 30%, rgba(15, 23, 42, 0.45) 75%, transparent 100%)",
          }}
        />
      </div>

      <div className="relative flex items-center gap-3.5">
        <div className="relative shrink-0">
          <UserAvatar username={handle} size={62} />
          <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-[var(--bg-card)] bg-[#22C55E]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[17px] font-extrabold tracking-tight text-[var(--text-primary)]">
            {display}
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-xs text-[var(--text-muted)]">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">{userCity}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#F59E0B]">
              <Crown className="h-3 w-3" />
              <span>{t.tiers[tier] ?? tier}</span>
            </span>
            <span className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
              {t.trustLabel(trustScore)}
            </span>
          </div>
        </div>
      </div>

      {stats && (
        <div className="relative mt-3 flex items-center gap-4 border-t border-[var(--border-hairline)] pt-2.5 text-[11.5px]">
          <span className="tabular-nums font-semibold text-[var(--text-primary)]">
            {stats.pinsCreated}{" "}
            <span className="font-normal text-[var(--text-muted)]">{t.pinsStat}</span>
          </span>
          <span className="tabular-nums font-semibold text-[var(--confirm-pine)]">
            {stats.likesReceived}{" "}
            <span className="font-normal text-[var(--text-muted)]">{t.likesStat}</span>
          </span>
        </div>
      )}
    </div>
  );

  const renderRecentPins = () => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-[var(--text-primary)]">
          {t.recentPostsLabel}
        </span>
        {recentPins.length > 0 && (
          <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--text-muted)] tabular-nums">
            {recentPins.length} <ArrowRight className="h-3 w-3" />
          </span>
        )}
      </div>
      {recentPins.length === 0 ? (
        <p className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-3 text-xs text-[var(--text-muted)]">
          {t.noRecentPosts}
        </p>
      ) : (
        <ul className="space-y-2">
          {recentPins.slice(0, isInspecting ? 3 : profileTab === "pins" ? 12 : 5).map((pin) => {
            const fare = formatFareEtb(pin.fareMinEtb, pin.fareMaxEtb);
            const tMeta = TRANSPORT_META[pin.transportType];
            return (
              <li key={pin.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelectPin?.(pin);
                    onClose();
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5 text-left transition-colors hover:border-[var(--border-active)]"
                >
                  <img
                    src={`/icons/transport/${pin.transportType}.png`}
                    alt={tMeta.shortLabel}
                    className="h-9 w-12 shrink-0 object-contain"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-bold text-[var(--text-primary)]">
                      {pin.fromPlace} → {pin.toPlace}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <span className="font-semibold" style={{ color: tMeta.color }}>
                        {t.transport[pin.transportType].shortLabel}
                      </span>
                      {fare && (
                        <>
                          <span>•</span>
                          <span className="tabular-nums font-semibold text-[var(--text-secondary)]">
                            {fare}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-[10.5px] text-[var(--text-muted)]">
                    <span className="tabular-nums">
                      {formatPinTimestamp(
                        pin.lastConfirmedAt,
                        lang,
                        useEthCalendar
                      )}
                    </span>
                    <MapPin className="h-3.5 w-3.5 text-[#3B82F6]" />
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        isInspecting
          ? `@${inspectUsername}`
          : auth
            ? `@${auth.username}`
            : t.quickSignInTitle
      }
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-4"
    >
      <div className="no-scrollbar max-h-[92dvh] w-full overflow-y-auto rounded-t-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] md:max-w-md md:rounded-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <div className="flex items-center gap-2.5">
            {(isInspecting || auth) && (
              <UserAvatar
                username={isInspecting ? inspectUsername! : auth!.username}
                size={28}
              />
            )}
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              {isInspecting
                ? `@${inspectUsername}`
                : auth
                  ? `@${auth.username}`
                  : t.quickSignInTitle}
            </h2>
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

        {isInspecting ? (
          <div className="space-y-4 p-4">
            {inspectLoading && (
              <div className="space-y-3">
                <div className="h-24 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]" />
                <div className="h-20 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]" />
              </div>
            )}

            {!inspectLoading && inspectError && (
              <p className="rounded-lg border border-[var(--signal-crimson)]/30 bg-[var(--signal-crimson)]/10 px-3 py-2 text-xs font-medium text-[var(--signal-crimson)]">
                {inspectError}
              </p>
            )}

            {!inspectLoading && profile && (
              <>
                {renderHeroAndStats(
                  profile.displayName,
                  profile.username,
                  profile.city,
                  profile.tier,
                  profile.trustScore,
                  profile.stats
                )}

                {currentUsername !== profile.username && onToggleFollowUser && (
                  <button
                    type="button"
                    disabled={followBusy}
                    onClick={handleInspectFollow}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      isFollowingInspected
                        ? "border-[var(--border-active)] bg-[var(--bg-active)] text-[var(--text-on-active)]"
                        : "border-[#2563EB] bg-[#2563EB] text-white hover:opacity-90"
                    }`}
                  >
                    {isFollowingInspected ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5" />
                        {t.following} @{profile.username}
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5" />
                        {t.followUser(profile.username)}
                      </>
                    )}
                  </button>
                )}

                {renderRecentPins()}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4 p-4">
            {auth ? (
              <div className="space-y-4">
                {renderHeroAndStats(
                  profile?.displayName ?? auth.displayName,
                  auth.username,
                  profile?.city ?? auth.city,
                  profile?.tier ?? auth.tier,
                  profile?.trustScore ?? auth.trustScore,
                  profile?.stats
                )}

                {/* Subscription Plan, Points, Trust & Upgrade */}
                {(() => {
                  const proExpiresAt =
                    profile?.proExpiresAt ?? auth.proExpiresAt ?? null;
                  const hasActiveProExpiry =
                    !proExpiresAt ||
                    new Date(proExpiresAt).getTime() > Date.now();
                  const isProActive =
                    (profile?.plan === "pro" || auth.plan === "pro") &&
                    hasActiveProExpiry;
                  const activePlan = isProActive ? "pro" : "free";
                  const points = profile?.points ?? auth.points ?? 0;
                  const trust = Math.max(
                    profile?.trustScore ?? 0,
                    auth.trustScore
                  );
                  const expiryIso =
                    activePlan === "pro"
                      ? proExpiresAt
                      : (profile?.trialEndsAt ?? auth.trialEndsAt);
                  const daysLeft = expiryIso
                    ? Math.max(
                        0,
                        Math.ceil(
                          (new Date(expiryIso).getTime() - Date.now()) /
                            (1000 * 60 * 60 * 24)
                        )
                      )
                    : null;
                  const formattedExpiry = expiryIso
                    ? new Date(expiryIso).toLocaleDateString(
                        lang === "am" ? "am-ET" : "en-US",
                        {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        }
                      )
                    : null;

                  return (
                    <>
                      {/* 3-Tab Segmented Bar */}
                      <div className="grid grid-cols-3 border-b border-[var(--border-hairline)] text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setProfileTab("overview")}
                          className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 transition-colors ${
                            profileTab === "overview"
                              ? "border-[#3B82F6] text-[var(--text-primary)]"
                              : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          <span>{lang === "am" ? "አጠቃላይ" : "Overview"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setProfileTab("pins")}
                          className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 transition-colors ${
                            profileTab === "pins"
                              ? "border-[#3B82F6] text-[var(--text-primary)]"
                              : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <Star className="h-3.5 w-3.5" />
                          <span>{lang === "am" ? "ምልክቶች" : "Pins"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setProfileTab("stats")}
                          className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 transition-colors ${
                            profileTab === "stats"
                              ? "border-[#3B82F6] text-[var(--text-primary)]"
                              : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <BarChart3 className="h-3.5 w-3.5" />
                          <span>{lang === "am" ? "መረጃ" : "Stats"}</span>
                        </button>
                      </div>

                      {activePlan !== "pro" && onStartProCheckout && (
                        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F59E0B]/30 bg-gradient-to-r from-[#2D2212] via-[#1C1917] to-[#171717] px-4 py-3 text-white shadow-sm">
                          <div className="flex min-w-0 items-center gap-3">
                            <Crown className="h-6 w-6 shrink-0 text-[#F59E0B]" />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-white">
                                {lang === "am" ? "Pro ባህሪያትን ይክፈቱ" : "Unlock Pro Features"}
                              </div>
                              <div className="truncate text-[11px] text-amber-100/75">
                                {lang === "am"
                                  ? "በ1 ዓመት Pro ተጨማሪ ይጠቀሙ"
                                  : "Get more from GuzoPin with Pro"}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onStartProCheckout();
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-[#0F172A] shadow-sm hover:bg-amber-50"
                          >
                            <span>{lang === "am" ? "አሻሽል" : "Upgrade"}</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      )}

                      {profileTab === "stats" && (
                        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Crown
                                className={`h-4 w-4 ${
                                  activePlan === "pro"
                                    ? "text-[#2563EB]"
                                    : "text-[var(--anbessa-amber)]"
                                }`}
                              />
                              <span className="text-xs font-bold text-[var(--text-primary)]">
                                {activePlan === "pro"
                                  ? "1-Year Pro • Premium"
                                  : t.planFreeTrialBadge}
                              </span>
                            </div>
                            {daysLeft !== null && (
                              <span className="tabular-nums text-[11px] font-semibold text-[var(--text-muted)]">
                                {activePlan === "pro" && formattedExpiry
                                  ? `${lang === "am" ? "እስከ" : "Expires"} ${formattedExpiry}`
                                  : daysLeft === 0
                                    ? t.trialEndedLabel
                                    : t.daysRemaining(daysLeft)}
                              </span>
                            )}
                          </div>
                          <div className="mt-2.5 flex items-center gap-3 text-xs">
                            <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                              {t.trustLabel(trust)}
                            </span>
                            <span className="text-[var(--border-hairline)]">|</span>
                            <span className="tabular-nums font-semibold text-[#2563EB]">
                              {t.pointsLabel(points)}
                            </span>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}

                {renderRecentPins()}
              </div>
            ) : (
              <form onSubmit={handleQuickSignIn} className="space-y-3">
                <p className="text-xs text-[var(--text-secondary)]">
                  {t.quickSignInBody}
                </p>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-primary)]">
                    {t.usernameLabel}
                  </label>
                  <div className="mt-1 flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 focus-within:border-[var(--minibus-cobalt)]">
                    <span className="text-sm font-semibold text-[var(--text-muted)]">
                      @
                    </span>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="selam_addis"
                      autoFocus
                      className="w-full bg-transparent px-1.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-passphrase"
                    className="block text-xs font-semibold text-[var(--text-primary)]"
                  >
                    {t.passphraseLabel}
                  </label>
                  <div className="mt-1 flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 focus-within:border-[var(--minibus-cobalt)]">
                    <input
                      id="auth-passphrase"
                      type={showPassphrase ? "text" : "password"}
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      placeholder="••••"
                      minLength={4}
                      required
                      autoComplete="current-password"
                      className="w-full bg-transparent py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassphrase((v) => !v)}
                      aria-label={
                        showPassphrase ? "Hide passphrase" : "Show passphrase"
                      }
                      aria-pressed={showPassphrase}
                      className="ml-2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--minibus-cobalt)]"
                    >
                      {showPassphrase ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    {t.passphraseHint}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-primary)]">
                      {t.displayNameLabel}
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Selam T."
                      className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-primary)]">
                      {t.homeCityLabel}
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
                    >
                      {ETHIOPIAN_CITIES.map((c) => (
                        <option key={c.slug} value={c.name}>
                          {lang === "am" ? c.nameAm : c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {gpsCoords && (
                  <p className="text-[11px] font-medium text-[var(--confirm-pine)]">
                    {t.autoDetectedCity(
                      lang === "am" ? activeCity.nameAm : activeCity.name
                    )}
                  </p>
                )}

                {error && (
                  <p className="rounded-lg border border-[var(--signal-crimson)]/30 bg-[var(--signal-crimson)]/10 px-3 py-2 text-xs font-medium text-[var(--signal-crimson)]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-[var(--minibus-cobalt)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {loading ? t.savingHandle : t.continueAsCommuter}
                </button>
              </form>
            )}

            {/* Card 1: Preferences */}
            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  {t.settingsTitle}
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {t.preferencesSubtitle}
                </p>
              </div>

              <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
                {/* Home City selector row */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <label
                    htmlFor="profile-home-city"
                    className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[#3B82F6]" />
                    {t.homeCityLabel}
                  </label>
                  {onSelectCity ? (
                    <select
                      id="profile-home-city"
                      value={activeCity.slug}
                      onChange={(e) => {
                        const found = ETHIOPIAN_CITIES.find(
                          (c) => c.slug === e.target.value
                        );
                        if (found) onSelectCity(found);
                      }}
                      className="max-w-[170px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] focus:border-[#3B82F6] focus:outline-none"
                    >
                      {ETHIOPIAN_CITIES.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {lang === "am" ? c.nameAm : c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      {lang === "am" ? activeCity.nameAm : activeCity.name}
                    </span>
                  )}
                </div>

                {/* Language toggle row */}
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                    <Globe className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {t.languageLabel}
                  </span>
                  <div className="flex rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeLang("en")}
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                        lang === "en"
                          ? "bg-[#2563EB] text-white"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLang("am")}
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                        lang === "am"
                          ? "bg-[#2563EB] text-white"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      አማርኛ
                    </button>
                  </div>
                </div>

                {/* Ethiopian Calendar toggle switch */}
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                    <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {t.ethCalendarLabel}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={useEthCalendar}
                    aria-label={t.ethCalendarLabel}
                    onClick={() => onChangeEthCalendar(!useEthCalendar)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                      useEthCalendar
                        ? "border-[#15803D] bg-[#15803D]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        useEthCalendar ? "translate-x-5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {/* Dark Theme toggle switch */}
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                    <Moon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {t.darkThemeLabel}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={theme === "dark"}
                    aria-label={t.darkThemeLabel}
                    onClick={() =>
                      onChangeTheme(theme === "dark" ? "light" : "dark")
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                      theme === "dark"
                        ? "border-[#2563EB] bg-[#2563EB]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        theme === "dark" ? "translate-x-5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Card 2: Application */}
            <div className="space-y-2">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  {t.applicationTitle}
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {t.applicationSubtitle}
                </p>
              </div>

              <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
                {/* Android App (v2.0.20) + Download APK */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-[var(--anbessa-amber)]" />
                    <div>
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        {t.androidApk}
                      </div>
                      <div className="tabular-nums text-[11px] text-[var(--text-muted)]">
                        v2.0.20
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onDownloadApk}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-3 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-[#3B82F6]/20"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t.downloadApkBtn}
                  </button>
                </div>

                {pushSupported && (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                      <BellRing className="h-3.5 w-3.5 text-[#3B82F6]" />
                      {t.pushAlertsLabel}
                    </span>
                    <button
                      type="button"
                      disabled={pushPermission === "granted"}
                      onClick={onEnablePush}
                      className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-60"
                    >
                      {pushPermission === "granted"
                        ? t.alertsEnabled
                        : pushPermission === "denied"
                          ? t.alertsBlocked
                          : t.enableAlerts}
                    </button>
                  </div>
                )}

                {canInstallPwa && (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                      <Smartphone className="h-3.5 w-3.5 text-[#3B82F6]" />
                      {t.installApp}
                    </span>
                    <button
                      type="button"
                      onClick={onInstallPwa}
                      className="rounded-full border border-[#2563EB] bg-[#2563EB]/10 px-3 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-[#2563EB]/20"
                    >
                      {t.installApp}
                    </button>
                  </div>
                )}

                {onOpenOnboarding && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenOnboarding();
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                      <Compass className="h-3.5 w-3.5 text-[#3B82F6]" />
                      {t.viewGuideBtn}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                  </button>
                )}
              </div>
            </div>

            {/* Bottom action pills */}
            <div className="flex flex-col gap-2 pt-1">
              {auth && (
                <button
                  type="button"
                  onClick={() => {
                    onSignOut();
                    onClose();
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[var(--signal-crimson)]/40 bg-transparent px-4 py-2.5 text-xs font-semibold text-[var(--signal-crimson)] hover:bg-[var(--signal-crimson)]/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {t.signOut}
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-full bg-gradient-to-r from-[#60A5FA] via-[#3B82F6] to-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
              >
                {t.doneLabel}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
