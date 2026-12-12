"use client";

import { useEffect, useState } from "react";
import {
  Award,
  BellRing,
  Calendar,
  Download,
  Eye,
  EyeOff,
  Globe,
  LogOut,
  Moon,
  Smartphone,
  Sun,
  User,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import type { AppLang, CityDTO, PublicUser, ThemeMode } from "@/lib/types";
import { ETHIOPIAN_CITIES } from "@/lib/cities";
import { fetchUserProfile, quickAuth } from "@/lib/api";
import { getStrings } from "@/lib/i18n";
import { getTierColor, type StoredAuth } from "@/lib/ui-helpers";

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
  onToggleFollowUser?: (username: string) => Promise<void>;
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
  onToggleFollowUser,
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
      setInspectLoading(true);
      fetchUserProfile(inspectUsername)
        .then((res) => setProfile(res.user))
        .catch((err) => {
          setProfile(null);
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
        .then((res) => setProfile(res.user))
        .catch(() => setProfile(null));
    } else {
      setProfile(null);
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
                <div className="h-16 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]" />
                <div className="grid grid-cols-3 gap-2">
                  <div className="h-14 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]" />
                  <div className="h-14 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]" />
                  <div className="h-14 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]" />
                </div>
              </div>
            )}

            {!inspectLoading && inspectError && (
              <p className="rounded-lg border border-[var(--signal-crimson)]/30 bg-[var(--signal-crimson)]/10 px-3 py-2 text-xs font-medium text-[var(--signal-crimson)]">
                {inspectError}
              </p>
            )}

            {!inspectLoading && profile && (
              <>
                <div className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[var(--text-primary)]">
                        {profile.displayName}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        @{profile.username}, {profile.city}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className="inline-flex items-center gap-1 text-xs font-bold"
                      style={{ color: getTierColor(profile.tier) }}
                    >
                      <Award className="h-3.5 w-3.5" />
                      {t.tiers[profile.tier] ?? profile.tier}
                    </div>
                    <div className="tabular-nums text-xs text-[var(--text-muted)]">
                      {t.trustLabel(profile.trustScore)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-center">
                    <div className="tabular-nums text-base font-bold text-[var(--text-primary)]">
                      {profile.stats.pinsCreated}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {t.spotsStat}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-center">
                    <div className="tabular-nums text-base font-bold text-[var(--confirm-pine)]">
                      {profile.stats.likesReceived}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {t.confirmedStat}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-center">
                    <div className="tabular-nums text-base font-bold text-[var(--minibus-cobalt)]">
                      {profile.followersCount ?? 0}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {t.followersStat}
                    </div>
                  </div>
                </div>

                {currentUsername !== profile.username && onToggleFollowUser && (
                  <button
                    type="button"
                    disabled={followBusy}
                    onClick={handleInspectFollow}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      isFollowingInspected
                        ? "border-[var(--border-active)] bg-[var(--bg-active)] text-[var(--text-on-active)]"
                        : "border-[var(--minibus-cobalt)] bg-[var(--minibus-cobalt)] text-white hover:opacity-90"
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
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4 p-4">
            {auth ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[var(--text-primary)]">
                        {profile?.displayName ?? auth.displayName}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        @{auth.username}, {profile?.city ?? auth.city}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className="inline-flex items-center gap-1 text-xs font-bold"
                      style={{
                        color: getTierColor(profile?.tier ?? auth.tier),
                      }}
                    >
                      <Award className="h-3.5 w-3.5" />
                      {t.tiers[profile?.tier ?? auth.tier] ??
                        (profile?.tier ?? auth.tier)}
                    </div>
                    <div className="tabular-nums text-xs text-[var(--text-muted)]">
                      {t.trustLabel(profile?.trustScore ?? auth.trustScore)}
                    </div>
                  </div>
                </div>

                {profile && (
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-center">
                      <div className="tabular-nums text-base font-bold text-[var(--text-primary)]">
                        {profile.stats.pinsCreated}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {t.spotsStat}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-center">
                      <div className="tabular-nums text-base font-bold text-[var(--confirm-pine)]">
                        {profile.stats.likesReceived}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {t.confirmedStat}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-center">
                      <div className="tabular-nums text-base font-bold text-[var(--minibus-cobalt)]">
                        {profile.followersCount ?? 0}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {t.followersStat}
                      </div>
                    </div>
                  </div>
                )}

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

            {/* Preferences & App Utilities */}
            <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-4">
              <div className="text-xs font-bold text-[var(--text-primary)]">
                {t.settingsTitle}
              </div>

              {/* Language Toggle */}
              <div className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2">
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

              {/* Theme Toggle */}
              <div className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2">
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

              {/* Ethiopian Calendar Toggle */}
              <div className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2">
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
