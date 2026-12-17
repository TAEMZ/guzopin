"use client";

import {
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  MapPin,
  UserCheck,
} from "lucide-react";
import type { AppLang, NotificationDTO } from "@/lib/types";
import { formatPinTimestamp, getStrings } from "@/lib/i18n";
import { UserAvatar } from "./UserAvatar";

interface NotificationsDrawerProps {
  open: boolean;
  notifications: NotificationDTO[];
  unreadCount: number;
  isAuthenticated: boolean;
  lang: AppLang;
  useEthCalendar: boolean;
  pushSupported: boolean;
  pushPermission: string;
  onEnablePush: () => Promise<void>;
  onClose: () => void;
  onMarkAllRead: () => Promise<void>;
  onSelectNotification: (notification: NotificationDTO) => void;
  onInspectUser?: (username: string) => void;
  onResolveUpdateRequest?: (
    notificationId: string,
    action: "approve" | "dismiss"
  ) => Promise<void>;
  onOpenAuth: () => void;
}

export function NotificationsDrawer({
  open,
  notifications,
  unreadCount,
  isAuthenticated,
  lang,
  useEthCalendar,
  pushSupported,
  pushPermission,
  onEnablePush,
  onClose,
  onMarkAllRead,
  onSelectNotification,
  onInspectUser,
  onResolveUpdateRequest,
  onOpenAuth,
}: NotificationsDrawerProps) {
  if (!open) return null;

  const t = getStrings(lang);
  const isAm = lang === "am";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.updatesTitle}
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
    >
      <div className="flex h-full w-full max-w-sm flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        {/* Header with pill Back button */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label={isAm ? "ተመለስ" : "Back"}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isAm ? "ተመለስ" : "Back"}</span>
            </button>

            <div className="flex min-w-0 items-center gap-1.5">
              <Bell className="h-4 w-4 shrink-0 text-[var(--text-primary)]" />
              <h2 className="truncate text-sm font-bold text-[var(--text-primary)]">
                {t.updatesTitle}
              </h2>
              {unreadCount > 0 && (
                <span className="tabular-nums shrink-0 rounded-full bg-[var(--minibus-cobalt)] px-2 py-0.5 text-[11px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </div>
          </div>

          {isAuthenticated && unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <CheckCheck className="h-3.5 w-3.5 text-[var(--confirm-pine)]" />
              <span>{t.markRead}</span>
            </button>
          )}
        </div>

        {/* Contextual Web Push opt-in bar */}
        {isAuthenticated && pushSupported && pushPermission === "default" && (
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-2.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {t.pushAlertsLabel}
            </span>
            <button
              type="button"
              onClick={onEnablePush}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--minibus-cobalt)] px-3 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
            >
              <BellRing className="h-3 w-3" />
              <span>{t.enableAlerts}</span>
            </button>
          </div>
        )}

        <div className="no-scrollbar flex-1 overflow-y-auto">
          {!isAuthenticated ? (
            <div className="p-6 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--minibus-cobalt)]">
                <Bell className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t.signInUpdatesTitle}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {t.signInUpdatesBody}
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="mt-4 rounded-full bg-[var(--minibus-cobalt)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              >
                {t.pickUsernameBtn}
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-6 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)]">
                <Bell className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t.noUpdatesTitle}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {t.noUpdatesBody}
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5 p-3">
              {notifications.map((item, idx) => {
                const isUnread = !item.read;
                const avatarUser = item.fromUsername || "guzopin";
                const delayMs = Math.min(idx * 35, 240);

                return (
                  <li
                    key={item.id}
                    style={{ animationDelay: `${delayMs}ms` }}
                    className={`gp-notif-card group relative overflow-hidden rounded-2xl border p-3 transition-all duration-200 ${
                      isUnread
                        ? "border-[var(--minibus-cobalt)]/45 bg-[var(--bg-card)] shadow-[0_0_0_1px_rgba(29,78,216,0.10),0_8px_20px_rgba(29,78,216,0.08)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-card)]/90 hover:border-[var(--text-muted)]/40"
                    }`}
                  >
                    {/* Crisp static unread accent bar */}
                    {isUnread && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-2.5 left-0 w-1 rounded-r-full bg-[var(--minibus-cobalt)]"
                      />
                    )}

                    <div className="flex items-start gap-3">
                      {/* Interactive Avatar */}
                      {item.fromUsername && onInspectUser ? (
                        <button
                          type="button"
                          onClick={() => onInspectUser(item.fromUsername)}
                          aria-label={`@${item.fromUsername}`}
                          className="shrink-0 rounded-full transition-transform duration-150 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--minibus-cobalt)]"
                        >
                          <UserAvatar username={avatarUser} size={38} />
                        </button>
                      ) : (
                        <UserAvatar
                          username={avatarUser}
                          size={38}
                          className="shrink-0"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onSelectNotification(item)}
                          className="block w-full text-left focus-visible:outline-none"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold leading-snug text-[var(--text-primary)] group-hover:text-[var(--minibus-cobalt)]">
                              {item.title}
                            </span>
                            <span className="tabular-nums shrink-0 text-[11px] font-medium text-[var(--text-muted)]">
                              {formatPinTimestamp(
                                item.createdAt,
                                lang,
                                useEthCalendar
                              )}
                            </span>
                          </div>

                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {item.body}
                          </p>
                        </button>

                        {item.note && (
                          <p className="mt-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
                            “{item.note}”
                          </p>
                        )}

                        {/* Interactive Action Row */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          {isUnread && (
                            <span className="rounded-full bg-[var(--minibus-cobalt)]/12 px-2 py-0.5 text-[10px] font-bold text-[var(--minibus-cobalt)]">
                              {t.unreadBadge}
                            </span>
                          )}

                          {item.pinId && (
                            <button
                              type="button"
                              onClick={() => onSelectNotification(item)}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--minibus-cobalt)]/50 hover:text-[var(--minibus-cobalt)]"
                            >
                              <MapPin className="h-3 w-3 text-[var(--minibus-cobalt)]" />
                              <span>{isAm ? "ፒን ይመልከቱ" : "View pin"}</span>
                            </button>
                          )}

                          {item.fromUsername && onInspectUser && (
                            <button
                              type="button"
                              onClick={() => onInspectUser(item.fromUsername)}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--minibus-cobalt)] transition-colors hover:bg-[var(--bg-subtle)]"
                            >
                              <UserCheck className="h-3 w-3" />
                              <span>@{item.fromUsername}</span>
                            </button>
                          )}

                          {item.type === "update_request" &&
                            (item.requestStatus === "pending" ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onResolveUpdateRequest?.(item.id, "approve")
                                  }
                                  className="inline-flex items-center gap-1 rounded-full bg-[var(--confirm-pine)] px-2.5 py-1 text-[11px] font-bold text-white transition-opacity hover:opacity-90"
                                >
                                  <Check className="h-3 w-3" />
                                  <span>{isAm ? "አጽድቅ" : "Approve"}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onResolveUpdateRequest?.(item.id, "dismiss")
                                  }
                                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                                >
                                  <span>{isAm ? "አልፈው" : "Dismiss"}</span>
                                </button>
                              </>
                            ) : item.requestStatus ? (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  item.requestStatus === "approved"
                                    ? "bg-[var(--confirm-pine)]/15 text-[var(--confirm-pine)]"
                                    : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                                }`}
                              >
                                {item.requestStatus === "approved"
                                  ? isAm
                                    ? "ጸድቋል"
                                    : "Approved"
                                  : isAm
                                    ? "ታልፏል"
                                    : "Dismissed"}
                              </span>
                            ) : null)}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
