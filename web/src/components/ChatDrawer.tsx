"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageSquare, RefreshCw, Send, X } from "lucide-react";
import type { AppLang, ChatMessageDTO, CityDTO } from "@/lib/types";
import { fetchChatMessages, postChatMessage } from "@/lib/api";
import { formatPinTimestamp, getStrings } from "@/lib/i18n";
import { getTierColor } from "@/lib/ui-helpers";

interface ChatDrawerProps {
  open: boolean;
  city: CityDTO;
  lang: AppLang;
  useEthCalendar: boolean;
  token: string | null;
  currentUsername: string | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onInspectUser?: (username: string) => void;
}

export function ChatDrawer({
  open,
  city,
  lang,
  useEthCalendar,
  token,
  currentUsername,
  onClose,
  onOpenAuth,
  onInspectUser,
}: ChatDrawerProps) {
  const t = getStrings(lang);
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const cityName = lang === "am" ? city.nameAm : city.name;

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchChatMessages(city.slug, 50);
      setMessages(res.messages ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load chat.");
    } finally {
      setLoading(false);
    }
  }, [city.slug]);

  useEffect(() => {
    if (!open) return;
    loadMessages();
  }, [open, loadMessages]);

  if (!open) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      onOpenAuth();
      return;
    }
    const text = draft.trim();
    if (!text) return;

    setSending(true);
    setError(null);
    try {
      const res = await postChatMessage(city.slug, text, token);
      setMessages((curr) => [res.message, ...curr]);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.cityChatTitle(cityName)}
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
    >
      <div className="flex h-full w-full max-w-sm flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 shrink-0 text-[var(--minibus-cobalt)]" />
              <h2 className="truncate text-sm font-bold text-[var(--text-primary)]">
                {t.cityChatTitle(cityName)}
              </h2>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              #{city.slug} - {t.chatTtlNote}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={loadMessages}
              disabled={loading}
              aria-label={t.refresh}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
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

        {/* Messages list */}
        <div className="flex-1 overflow-y-auto">
          {loading && messages.length === 0 ? (
            <div className="divide-y divide-[var(--border-hairline)]">
              {[1, 2, 3].map((i) => (
                <div key={i} className="space-y-2 p-4">
                  <div className="h-3.5 w-24 rounded bg-[var(--border-hairline)]" />
                  <div className="h-4 w-5/6 rounded bg-[var(--border-hairline)]" />
                </div>
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {t.noChatMessages}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {messages.map((msg) => {
                const isMe =
                  currentUsername &&
                  msg.authorUsername.toLowerCase() ===
                    currentUsername.toLowerCase();
                return (
                  <li key={msg.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectUser?.(msg.authorUsername)}
                        className="text-left text-xs font-bold text-[var(--text-primary)] hover:text-[var(--minibus-cobalt)]"
                      >
                        @{msg.authorUsername}
                        {isMe ? " (you)" : ""}
                      </button>
                      <span
                        className="text-[10px] font-semibold"
                        style={{ color: getTierColor(msg.authorTier) }}
                      >
                        {t.tiers[msg.authorTier] ?? msg.authorTier}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text-primary)]">
                      {msg.message}
                    </p>
                    {msg.pinSummary && (
                      <div className="mt-1.5 break-words rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-[11px] text-[var(--text-secondary)]">
                        {msg.pinSummary}
                      </div>
                    )}
                    <div className="tabular-nums mt-1 text-[10px] text-[var(--text-muted)]">
                      {formatPinTimestamp(msg.createdAt, lang, useEthCalendar)}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Compose bar */}
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
          {error && (
            <p className="mb-2 rounded border border-[var(--signal-crimson)]/40 bg-[var(--signal-crimson)]/10 px-2.5 py-1.5 text-[11px] font-medium text-[var(--signal-crimson)]">
              {error}
            </p>
          )}
          {!token ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              className="w-full rounded-lg bg-[var(--minibus-cobalt)] px-3 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              {t.signInToChat}
            </button>
          ) : (
            <form onSubmit={handleSend} className="flex items-center gap-2">
              <input
                type="text"
                maxLength={280}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t.chatPlaceholder(cityName)}
                className="min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--minibus-cobalt)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label={t.sendMessage}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--minibus-cobalt)] px-3 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{sending ? "..." : t.sendMessage}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
