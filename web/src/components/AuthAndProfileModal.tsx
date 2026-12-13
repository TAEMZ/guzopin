"use client";

import { useEffect, useState } from "react";
import {
  BellRing,
  Calendar,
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
  Sun,
  User,
  UserCheck,
  UserPlus,
  X,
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
    stats?: PublicUser["stats"],
    followersCount?: number
  ) => (
    <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
      {/* Curved lighter-blue hero header */}
      <div className="relative rounded-b-[22px] bg-gradient-to-br from-[#60A5FA] via-[#3B82F6] to-[#2563EB] px-4 pb-5 pt-4 text-white">
        <div className="flex items-center gap-3.5">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/35 bg-white/20 backdrop-blur-sm">
            <User className="h-7 w-7 text-white" />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#2563EB] bg-[#FBBF24] text-[#0F172A]">
              <Star className="h-2.5 w-2.5 fill-current" />
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-extrabold tracking-tight">
              {display}
            </div>
            <div className="truncate text-xs font-medium text-white/85">
              @{handle} | {userCity}
            </div>
            <div className="mt-1 tabular-nums text-[11px] font-bold text-white/95">
              {t.trustLabel(trustScore)}
            </div>
          </div>
        </div>
      </div>

      {/* Inline stats strip with clean | dividers (no SaaS 3-card grid) */}
      <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 px-4 py-2.5 text-xs">
        <span
          className="font-bold"
          style={{ color: getTierColor(tier) }}
        >
          {t.tiers[tier] ?? tier}
        </span>
        {stats && (
          <>
            <span className="text-[var(--border-hairline)]">|</span>
            <span className="tabular-nums font-semibold text-[var(--text-primary)]">
              {stats.pinsCreated}{" "}
              <span className="font-normal text-[var(--text-muted)]">
                {t.spotsStat}
              </span>
            </span>
            <span className="text-[var(--border-hairline)]">|</span>
            <span className="tabular-nums font-semibold text-[var(--confirm-pine)]">
              {stats.likesReceived}{" "}
              <span className="font-normal text-[var(--text-muted)]">
                {t.confirmedStat}
              </span>
            </span>
            <span className="text-[var(--border-hairline)]">|</span>
            <span className="tabular-nums font-semibold text-[#2563EB]">
              {followersCount ?? 0}{" "}
              <span className="font-normal text-[var(--text-muted)]">
                {t.followersStat}
              </span>
            </span>
          </>
        )}
      </div>
    </div>
  );

  const renderRecentPins = () => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[var(--text-primary)]">
          {t.recentPostsLabel}
        </span>
        <span className="tabular-nums text-[11px] font-medium text-[var(--text-muted)]">
          {recentPins.length}
        </span>
      </div>
      {recentPins.length === 0 ? (
        <p className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5 text-xs text-[var(--text-muted)]">
          {t.noRecentPosts}
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
          {recentPins.slice(0, 8).map((pin) => {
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
                  className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-[var(--text-primary)]">
                      {pin.fromPlace} → {pin.toPlace}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <span style={{ color: tMeta.color }} className="font-semibold">
                        {t.transport[pin.transportType].shortLabel}
                      </span>
                      {fare && (
                        <>
                          <span>|</span>
                          <span className="tabular-nums bg-gradient-to-r from-[#2563EB] to-[#64748B] bg-clip-text font-bold text-transparent">
                            {fare}
                          </span>
                        </>
                      )}
                      <span>|</span>
                      <span className="tabular-nums">
                        {formatPinTimestamp(
                          pin.lastConfirmedAt,
                          lang,
                          useEthCalendar
                        )}
                      </span>
                    </div>
                  </div>
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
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
      <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] md:max-w-md md:rounded-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            {isInspecting
              ? `@${inspectUsername}`
              : auth
                ? `@${auth.username}`
                : t.quickSignInTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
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
                  profile.stats,
                  profile.followersCount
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
                  profile?.stats,
                  profile?.followersCount
                )}

                {renderRecentPins()}

                <button
                  type="button"
                  onClick={() => {
                    onSignOut();
                    onClose();
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-2 text-xs font-semibold text-[var(--signal-crimson)] hover:bg-[var(--signal-crimson)]/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {t.signOut}
                </button>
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

            {/* Preferences & App Utilities (Grouped Card) */}
            <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-4">
              <div className="text-xs font-bold text-[var(--text-primary)]">
                {t.settingsTitle}
              </div>

              <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
                {/* City */}
                <div className="flex items-center justify-between px-3 py-2.5">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                    <MapPin className="h-3.5 w-3.5 text-[#3B82F6]" />
                    {t.cityLabel}
                  </span>
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {lang === "am" ? activeCity.nameAm : activeCity.name}
                  </span>
                </div>

                {/* Language Toggle */}
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                    <Globe className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {t.languageLabel}
                  </span>
                  <div className="flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeLang("en")}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                        lang === "en"
                          ? "bg-[var(--bg-active)] text-[var(--text-on-active)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLang("am")}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                        lang === "am"
                          ? "bg-[var(--bg-active)] text-[var(--text-on-active)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      አማ
                    </button>
                  </div>
                </div>

                {/* Ethiopian Calendar Toggle */}
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                    <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {t.ethCalendarLabel}
                  </span>
                  <div className="flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeEthCalendar(true)}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                        useEthCalendar
                          ? "bg-[var(--confirm-pine)] text-white"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {t.onLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeEthCalendar(false)}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                        !useEthCalendar
                          ? "bg-[var(--bg-active)] text-[var(--text-on-active)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {t.offLabel}
                    </button>
                  </div>
                </div>

                {/* Theme Toggle */}
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                    {theme === "dark" ? (
                      <Moon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    ) : (
                      <Sun className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    )}
                    {t.themeLabel}
                  </span>
                  <div className="flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeTheme("light")}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                        theme === "light"
                          ? "bg-[var(--bg-active)] text-[var(--text-on-active)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {t.themeLight}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTheme("dark")}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                        theme === "dark"
                          ? "bg-[var(--bg-active)] text-[var(--text-on-active)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {t.themeDark}
                    </button>
                  </div>
                </div>

                {/* City Chat */}
                {onOpenChat && (
                  <button
                    type="button"
                    onClick={onOpenChat}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                      <MessageSquare className="h-3.5 w-3.5 text-[var(--minibus-cobalt)]" />
                      {t.cityChatTitle(
                        lang === "am" ? activeCity.nameAm : activeCity.name
                      )}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--minibus-cobalt)]">
                      {t.viewLabel}
                    </span>
                  </button>
                )}
              </div>

              {/* Push Notifications & App Install / APK */}
              <div className="flex flex-wrap gap-2 pt-1">
                {pushSupported && (
                  <button
                    type="button"
                    disabled={pushPermission === "granted"}
                    onClick={onEnablePush}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-60"
                  >
                    <BellRing className="h-3.5 w-3.5 text-[var(--minibus-cobalt)]" />
                    {pushPermission === "granted"
                      ? t.alertsEnabled
                      : pushPermission === "denied"
                        ? t.alertsBlocked
                        : t.enableAlerts}
                  </button>
                )}

                {canInstallPwa && (
                  <button
                    type="button"
                    onClick={onInstallPwa}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--minibus-cobalt)] bg-[var(--minibus-cobalt)]/10 px-3 py-2 text-xs font-semibold text-[var(--minibus-cobalt)] hover:bg-[var(--minibus-cobalt)]/20"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    {t.installApp}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onDownloadApk}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--anbessa-amber)]" />
                  {t.androidApk}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
