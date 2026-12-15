"use client";

import { Bell, BellRing, Check, CheckCheck, UserCheck, X } from "lucide-react";
import type { AppLang, NotificationDTO } from "@/lib/types";
import { formatPinTimestamp, getStrings } from "@/lib/i18n";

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.updatesTitle}
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
    >
      <div className="flex h-full w-full max-w-sm flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[var(--text-primary)]" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              {t.updatesTitle}{" "}
              {unreadCount > 0 && (
                <span className="tabular-nums ml-1 rounded bg-[var(--minibus-cobalt)] px-1.5 py-0.5 text-[11px] font-semibold text-white">
                  {unreadCount}
                </span>
              )}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated && unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <CheckCheck className="h-3.5 w-3.5 text-[var(--confirm-pine)]" />
                {t.markRead}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.cancel}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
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
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--minibus-cobalt)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
            >
              <BellRing className="h-3 w-3" />
              {t.enableAlerts}
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {!isAuthenticated ? (
            <div className="p-6 text-center">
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
                className="mt-4 rounded-lg bg-[var(--minibus-cobalt)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                {t.pickUsernameBtn}
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t.noUpdatesTitle}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {t.noUpdatesBody}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {notifications.map((item) => (
                <li
                  key={item.id}
                  className={`px-4 py-3 transition-colors ${
                    item.read ? "bg-[var(--bg-surface)]" : "bg-[var(--bg-card)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectNotification(item)}
                    className="block w-full text-left hover:opacity-90"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        {item.title}
                      </span>
                      <span className="tabular-nums shrink-0 text-[11px] text-[var(--text-muted)]">
                        {formatPinTimestamp(item.createdAt, lang, useEthCalendar)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {item.body}
                    </p>
                  </button>

                  {item.type === "update_request" && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {item.fromUsername && (
                        <button
                          type="button"
                          onClick={() => onInspectUser?.(item.fromUsername)}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--minibus-cobalt)] hover:bg-[var(--bg-subtle)]"
                        >
                          <UserCheck className="h-3 w-3" />
                          @{item.fromUsername}
                        </button>
                      )}
                      {item.requestStatus === "pending" ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onResolveUpdateRequest?.(item.id, "approve")
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--confirm-pine)] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
                          >
                            <Check className="h-3 w-3" />
                            {lang === "am" ? "አጽድቅ" : "Approve"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onResolveUpdateRequest?.(item.id, "dismiss")
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            {lang === "am" ? "አልፈው" : "Dismiss"}
                          </button>
                        </>
                      ) : item.requestStatus ? (
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            item.requestStatus === "approved"
                              ? "bg-[var(--confirm-pine)]/15 text-[var(--confirm-pine)]"
                              : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                          }`}
                        >
                          {item.requestStatus === "approved"
                            ? lang === "am"
                              ? "ጸድቋል"
                              : "Approved"
                            : lang === "am"
                              ? "ታልፏል"
                              : "Dismissed"}
                        </span>
                      ) : null}
                    </div>
                  )}

                  {!item.read && item.type !== "update_request" && (
                    <span className="mt-1.5 inline-block rounded bg-[var(--minibus-cobalt)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--minibus-cobalt)]">
                      {t.unreadBadge}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
