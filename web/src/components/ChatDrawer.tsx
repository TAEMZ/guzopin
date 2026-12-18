"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Hash,
  ImagePlus,
  Lock,
  MapPin,
  MessageSquare,
  Navigation,
  Paperclip,
  RefreshCw,
  Reply,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type {
  AppLang,
  ChatAccessInfo,
  ChatMessageDTO,
  ChatReplySnippet,
  ChatSharedLocation,
  CityDTO,
  PinDTO,
} from "@/lib/types";
import {
  ApiError,
  deleteChatMessage,
  fetchChatMessages,
  postChatMessage,
} from "@/lib/api";
import { formatPinTimestamp, getStrings } from "@/lib/i18n";
import { formatFareEtb, getTierColor, TRANSPORT_META } from "@/lib/ui-helpers";
import { UserAvatar } from "./UserAvatar";

interface ChatDrawerProps {
  open: boolean;
  city: CityDTO;
  lang: AppLang;
  useEthCalendar: boolean;
  token: string | null;
  currentUsername: string | null;
  followedUsers: Set<string>;
  nearbyPins: PinDTO[];
  gpsCoords: [number, number] | null; // [lat, lng]
  mapCenter: [number, number]; // [lng, lat]
  initialSharePin?: PinDTO | null;
  onClearInitialSharePin?: () => void;
  onClose: () => void;
  onOpenAuth: () => void;
  onInspectUser?: (username: string) => void;
  onJumpToPin?: (pinId: string, lat?: number, lng?: number) => void;
  onStartProCheckout?: () => void;
}

async function compressChatImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const maxDim = 720;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function renderMessageWithMentions(text: string) {
  const parts = text.split(/(@[a-zA-Z0-9_]{3,24})/g);
  return parts.map((part, idx) => {
    if (/^@[a-zA-Z0-9_]{3,24}$/.test(part)) {
      return (
        <span key={idx} className="font-semibold text-[#2563EB] dark:text-[#60A5FA]">
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function ChatDrawer({
  open,
  city,
  lang,
  useEthCalendar,
  token,
  currentUsername,
  followedUsers,
  nearbyPins,
  gpsCoords,
  mapCenter,
  initialSharePin,
  onClearInitialSharePin,
  onClose,
  onOpenAuth,
  onInspectUser,
  onJumpToPin,
  onStartProCheckout,
}: ChatDrawerProps) {
  const t = getStrings(lang);
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [chatAccess, setChatAccess] = useState<ChatAccessInfo | null>(null);
  const [chatLocked, setChatLocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Slack + Telegram composer attachments & reply
  const [replyTo, setReplyTo] = useState<ChatReplySnippet | null>(null);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [compressingImg, setCompressingImg] = useState(false);
  const [sharedLocation, setSharedLocation] =
    useState<ChatSharedLocation | null>(null);
  const [sharedPin, setSharedPin] = useState<PinDTO | null>(null);
  const [pinPickerOpen, setPinPickerOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const msgRefs = useRef<Record<string, HTMLLIElement | null>>({});

  const repliesByParentId = useMemo(() => {
    const map = new Map<string, ChatMessageDTO[]>();
    for (const m of messages) {
      const pid = m.replyTo?.id;
      if (!pid) continue;
      const list = map.get(pid);
      if (list) list.push(m);
      else map.set(pid, [m]);
    }
    return map;
  }, [messages]);

  const activeThreadRoot = useMemo(
    () => (activeThreadId ? messages.find((m) => m.id === activeThreadId) ?? null : null),
    [activeThreadId, messages]
  );

  const jumpToMessage = useCallback((targetId: string) => {
    setActiveThreadId(null);
    requestAnimationFrame(() => {
      const el = msgRefs.current[targetId];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightedId(targetId);
        window.setTimeout(() => {
          setHighlightedId((curr) => (curr === targetId ? null : curr));
        }, 1800);
      }
    });
  }, []);

  const cityName = lang === "am" ? city.nameAm : city.name;

  useEffect(() => {
    if (open && initialSharePin) {
      setSharedPin(initialSharePin);
      setPinPickerOpen(false);
      onClearInitialSharePin?.();
    }
  }, [open, initialSharePin, onClearInitialSharePin]);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchChatMessages(city.slug, 50, token);
      setMessages(res.messages ?? []);
      setChatAccess(res.chatAccess ?? null);
      setChatLocked(
        Boolean(
          res.chatAccess &&
            !res.chatAccess.unlocked &&
            res.chatAccess.reason === "trial_expired"
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load chat.");
    } finally {
      setLoading(false);
    }
  }, [city.slug, token]);

  useEffect(() => {
    if (!open) return;
    loadMessages();
  }, [open, loadMessages]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [open, messages.length]);

  const followedList = useMemo(
    () => Array.from(followedUsers).sort(),
    [followedUsers]
  );

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return followedList.filter((u) => u.includes(q)).slice(0, 6);
  }, [followedList, mentionQuery]);

  if (!open) return null;

  const isTrialExpired =
    chatLocked ||
    (chatAccess !== null &&
      !chatAccess.unlocked &&
      chatAccess.reason === "trial_expired");

  const handleDraftChange = (val: string) => {
    setDraft(val);
    const match = val.match(/(?:^|\s)@([a-zA-Z0-9_]{0,24})$/);
    if (match) {
      setMentionQuery(match[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const handleInsertMention = (username: string) => {
    const next = draft.replace(
      /(?:^|\s)@([a-zA-Z0-9_]{0,24})$/,
      (full) => `${full.startsWith(" ") ? " " : ""}@${username} `
    );
    setDraft(next);
    setMentionQuery(null);
    inputRef.current?.focus();
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingImg(true);
    setError(null);
    try {
      const dataUrl = await compressChatImage(file);
      setImageDataUrl(dataUrl);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not process image."
      );
    } finally {
      setCompressingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAttachLocation = () => {
    if (gpsCoords) {
      setSharedLocation({
        lat: gpsCoords[0],
        lng: gpsCoords[1],
        label: t.myGpsLocation,
      });
    } else {
      setSharedLocation({
        lat: mapCenter[1],
        lng: mapCenter[0],
        label: t.currentMapLocation,
      });
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      onOpenAuth();
      return;
    }
    const text = draft.trim();
    if (!text && !imageDataUrl && !sharedLocation && !sharedPin) return;

    // Extract @mentions restricted to followedUsers
    const foundMentions = Array.from(
      new Set(
        (text.match(/@([a-zA-Z0-9_]{3,24})/g) ?? [])
          .map((m) => m.slice(1).toLowerCase())
          .filter((u) => followedUsers.has(u))
      )
    );

    setSending(true);
    setError(null);
    try {
      const effectiveReplyToId = activeThreadRoot?.id ?? replyTo?.id ?? null;
      const res = await postChatMessage(city.slug, text, token, {
        replyToId: effectiveReplyToId,
        imageDataUrl: imageDataUrl ?? null,
        mentions: foundMentions,
        sharedLocation: sharedLocation ?? null,
        sharedPinId: sharedPin?.id ?? null,
      });
      setMessages((curr) => [...curr, res.message]);
      setDraft("");
      if (!activeThreadRoot) {
        setReplyTo(null);
      }
      setImageDataUrl(null);
      setSharedLocation(null);
      setSharedPin(null);
      setMentionQuery(null);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.status === 403 &&
        err.code === "CHAT_LOCKED"
      ) {
        setChatLocked(true);
      } else {
        setError(
          err instanceof Error ? err.message : "Could not send message."
        );
      }
    } finally {
      setSending(false);
    }
  };

  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);

  const handleDeleteMessage = async (msgId: string) => {
    if (!token) return;
    try {
      await deleteChatMessage(msgId, token);
      setMessages((curr) => curr.filter((m) => m.id !== msgId));
      setConfirmDeleteMsgId(null);
      if (activeThreadId === msgId) {
        setActiveThreadId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete message.");
    }
  };

  const canSend =
    Boolean(draft.trim() || imageDataUrl || sharedLocation || sharedPin) &&
    !sending &&
    !compressingImg;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.cityChatTitle(cityName)}
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Transit-dispatch Slack-inspired Header */}
        <div className="gp-dispatch-header">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {activeThreadRoot ? (
                <button
                  type="button"
                  onClick={() => setActiveThreadId(null)}
                  aria-label="Back to chat"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
              ) : (
                <span
                  style={{
                    background:
                      "linear-gradient(135deg, var(--enamel-pine), var(--enamel-glaze))",
                  }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg shadow-sm"
                >
                  <Hash className="h-3.5 w-3.5 text-white" />
                </span>
              )}
              <h2 className="truncate text-sm font-extrabold tracking-tight">
                {activeThreadRoot
                  ? `Thread · @${activeThreadRoot.authorUsername}`
                  : cityName}
              </h2>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-300">
              {activeThreadRoot
                ? `${(repliesByParentId.get(activeThreadRoot.id) ?? []).length} replies · Replying directly to this thread`
                : t.chatTtlNote}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={loadMessages}
              disabled={loading}
              aria-label={t.refresh}
              className="rounded-lg border border-white/15 bg-white/10 p-1.5 text-slate-200 hover:bg-white/20 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={lang === "am" ? "ተመለስ" : "Back"}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{lang === "am" ? "ተመለስ" : "Back"}</span>
            </button>
          </div>
        </div>

        {/* Messages feed (Slack-inspired flat rows) */}
        <div className="relative flex flex-1 flex-col overflow-hidden">
          <div
            aria-hidden="true"
            style={{ backgroundImage: "url('/images/community-chat-bg.png')" }}
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-[0.12] saturate-[0.85] dark:opacity-[0.17]"
          />
          <div ref={listRef} className="no-scrollbar relative z-10 flex-1 overflow-y-auto">
          {loading && messages.length === 0 ? (
            <div className="space-y-4 p-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-start gap-3">
                  <div className="h-9 w-9 shrink-0 rounded-full bg-[var(--border-hairline)]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-28 rounded bg-[var(--border-hairline)]" />
                    <div className="h-4 w-5/6 rounded bg-[var(--border-hairline)]" />
                  </div>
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
            <ul className="space-y-3 px-3 py-3">
              {activeThreadRoot && (
                <li className="mb-1 flex items-center justify-between rounded-full bg-[#1F6F50]/12 px-3.5 py-1.5 text-[11px] font-semibold text-[#1F6F50] dark:text-[#84D2A7]">
                  <span>Thread</span>
                  <button
                    type="button"
                    onClick={() => jumpToMessage(activeThreadRoot.id)}
                    className="underline hover:opacity-80"
                  >
                    Jump in chat
                  </button>
                </li>
              )}
              {(activeThreadRoot
                ? [
                    activeThreadRoot,
                    ...(repliesByParentId.get(activeThreadRoot.id) ?? []),
                  ]
                : messages
              ).map((msg) => {
                const isMe =
                  currentUsername &&
                  msg.authorUsername.toLowerCase() ===
                    currentUsername.toLowerCase();
                const isReply = Boolean(msg.replyTo);
                const threadReplies = repliesByParentId.get(msg.id) ?? [];
                const isHighlighted = highlightedId === msg.id;
                const bubbleClass = isReply
                  ? "gp-bubble-thread"
                  : isMe
                    ? "gp-bubble-me"
                    : "gp-bubble-normal";
                return (
                  <li
                    key={msg.id}
                    ref={(el) => {
                      if (!activeThreadRoot) {
                        msgRefs.current[msg.id] = el;
                      }
                    }}
                    className={`group flex items-start gap-2.5 ${isMe && !isReply ? "flex-row-reverse" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => onInspectUser?.(msg.authorUsername)}
                      aria-label={`@${msg.authorUsername}`}
                      className="mt-0.5 shrink-0 rounded-full transition-transform hover:scale-105"
                    >
                      <UserAvatar username={msg.authorUsername} size={34} />
                    </button>

                    <div
                      className={`min-w-0 flex flex-col ${isMe && !isReply ? "items-end" : "items-start"} flex-1`}
                    >
                      <div
                        className={`${bubbleClass} ${isHighlighted ? "gp-chat-highlight" : ""}`}
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <div className="flex min-w-0 items-baseline gap-1.5">
                            <button
                              type="button"
                              onClick={() => onInspectUser?.(msg.authorUsername)}
                              className="truncate text-left text-[12.5px] font-bold text-[var(--text-primary)] hover:underline"
                            >
                              @{msg.authorUsername}
                              {isMe ? " (you)" : ""}
                            </button>
                            <span className="tabular-nums shrink-0 text-[10px] text-[var(--text-muted)]">
                              {formatPinTimestamp(msg.createdAt, lang, useEthCalendar)}
                            </span>
                          </div>
                          {token && !isTrialExpired && (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTo({
                                  id: msg.id,
                                  username: msg.authorUsername,
                                  text:
                                    msg.message ||
                                    (msg.sharedPin
                                      ? `${msg.sharedPin.fromPlace} - ${msg.sharedPin.toPlace}`
                                      : msg.sharedLocation
                                        ? msg.sharedLocation.label
                                        : "[Photo]"),
                                });
                                inputRef.current?.focus();
                              }}
                              aria-label={t.replyAction}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] opacity-80 hover:bg-black/5 hover:text-[#1F6F50] dark:hover:bg-white/10"
                            >
                              <Reply className="h-3 w-3" />
                              <span>{t.replyAction}</span>
                            </button>
                          )}
                          {token &&
                            currentUsername &&
                            msg.authorUsername.toLowerCase() ===
                              currentUsername.toLowerCase() &&
                            (confirmDeleteMsgId === msg.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMessage(msg.id)}
                                  className="rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-red-700"
                                >
                                  {lang === "am" ? "አጥፋ" : "Delete"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMsgId(null)}
                                  className="rounded-md px-1 py-0.5 text-[10px] text-[var(--text-muted)] hover:underline"
                                >
                                  {t.cancel}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMsgId(msg.id)}
                                aria-label="Delete message"
                                className="inline-flex shrink-0 items-center rounded-full p-1 text-[var(--text-muted)] opacity-80 hover:bg-red-500/10 hover:text-red-500"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            ))}
                        </div>

                        {/* Compact pill quote -> jumps to parent */}
                        {msg.replyTo && !activeThreadRoot && (
                          <button
                            type="button"
                            onClick={() => jumpToMessage(msg.replyTo!.id)}
                            className="gp-quote-pill"
                          >
                            <span className="shrink-0 text-[11px] font-semibold text-[#B45309] dark:text-[#FCD34D]">
                              @{msg.replyTo.username}
                            </span>
                            <span className="truncate text-[11px] text-[var(--text-muted)]">
                              {msg.replyTo.text}
                            </span>
                          </button>
                        )}

                      {/* Message text */}
                      {msg.message && (
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--text-primary)]">
                          {renderMessageWithMentions(msg.message)}
                        </p>
                      )}

                      {/* Image attachment */}
                      {msg.imageDataUrl && (
                        <div className="mt-2 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
                          <img
                            src={msg.imageDataUrl}
                            alt="Chat attachment"
                            className="max-h-56 w-full object-cover"
                          />
                        </div>
                      )}

                      {/* Shared Location card */}
                      {msg.sharedLocation && (
                        <div className="mt-2 flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#3B82F6]/15 text-[#3B82F6]">
                              <MapPin className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-bold text-[var(--text-primary)]">
                                {msg.sharedLocation.label}
                              </div>
                              <div className="tabular-nums text-[10.5px] text-[var(--text-muted)]">
                                {msg.sharedLocation.lat.toFixed(4)}° N,{" "}
                                {msg.sharedLocation.lng.toFixed(4)}° E
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToPin?.(
                                "",
                                msg.sharedLocation!.lat,
                                msg.sharedLocation!.lng
                              );
                              onClose();
                            }}
                            className="shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[#3B82F6] hover:text-[#3B82F6]"
                          >
                            {t.viewPinOnMap}
                          </button>
                        </div>
                      )}

                      {/* Shared Transit Pin card */}
                      {msg.sharedPin && (
                        <div className="mt-2 flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                              <span className="truncate font-bold text-[var(--text-primary)]">
                                {msg.sharedPin.fromPlace} to{" "}
                                {msg.sharedPin.toPlace}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                              <span
                                className="font-semibold"
                                style={{
                                  color:
                                    TRANSPORT_META[msg.sharedPin.transportType]
                                      ?.color ?? "#3B82F6",
                                }}
                              >
                                {t.transport[msg.sharedPin.transportType]
                                  ?.shortLabel ?? msg.sharedPin.transportType}
                              </span>
                              {msg.sharedPin.fareLabel && (
                                <span className="tabular-nums font-bold text-[var(--anbessa-amber)]">
                                  {msg.sharedPin.fareLabel}
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToPin?.(msg.sharedPin!.id);
                              onClose();
                            }}
                            className="shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[#3B82F6] hover:text-[#3B82F6]"
                          >
                            {t.viewPinOnMap}
                          </button>
                        </div>
                      )}

                      {msg.pinSummary && !msg.sharedPin && (
                        <div className="mt-1.5 break-words rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]">
                          {msg.pinSummary}
                        </div>
                      )}

                      {/* Slack-style clickable thread link */}
                      {!activeThreadRoot && threadReplies.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveThreadId(msg.id)}
                          className="gp-thread-link"
                        >
                          <MessageSquare className="h-3 w-3" />
                          <span>
                            {threadReplies.length}{" "}
                            {threadReplies.length === 1 ? "reply" : "replies"} ›
                          </span>
                        </button>
                      )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          </div>
        </div>

        {/* Compose / Lock Footer */}
        <div className="relative border-t border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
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
              className="w-full rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
            >
              {t.signInToChat}
            </button>
          ) : isTrialExpired ? (
            <div className="rounded-xl border border-[#3B82F6]/40 bg-[#3B82F6]/10 p-3.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--text-primary)]">
                <Lock className="h-4 w-4 text-[#2563EB]" />
                <span>{t.chatTrialEndedTitle}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {t.chatTrialEndedBody}
              </p>
              {onStartProCheckout && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartProCheckout();
                  }}
                  className="mt-2.5 w-full rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                >
                  {t.unlockProChapaBtn}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {/* @Mention autocomplete dropdown (Followed users only) */}
              {mentionQuery !== null && (
                <div className="absolute bottom-full left-3 right-3 mb-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-lg">
                  {mentionCandidates.length === 0 ? (
                    <div className="px-2.5 py-1.5 text-[11px] text-[var(--text-muted)]">
                      {t.noFollowedToMention}
                    </div>
                  ) : (
                    <ul className="divide-y divide-[var(--border-hairline)]">
                      {mentionCandidates.map((u) => (
                        <li key={u}>
                          <button
                            type="button"
                            onClick={() => handleInsertMention(u)}
                            className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-card)] hover:text-[#2563EB]"
                          >
                            <span>@{u}</span>
                            <span className="text-[10px] text-[var(--text-muted)]">
                              {t.following}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Share Pin inline picker */}
              {pinPickerOpen && (
                <div className="max-h-40 overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-[var(--text-primary)]">
                    <span>{t.selectPinToShare}</span>
                    <button
                      type="button"
                      onClick={() => setPinPickerOpen(false)}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    {nearbyPins.slice(0, 10).map((pin) => (
                      <button
                        key={pin.id}
                        type="button"
                        onClick={() => {
                          setSharedPin(pin);
                          setPinPickerOpen(false);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-left text-[11px] hover:border-[#3B82F6]"
                      >
                        <span className="truncate font-semibold text-[var(--text-primary)]">
                          {pin.fromPlace} - {pin.toPlace}
                        </span>
                        <span className="shrink-0 font-medium text-[#2563EB]">
                          {formatFareEtb(pin.fareMinEtb, pin.fareMaxEtb) ??
                            t.transport[pin.transportType].shortLabel}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Active reply / attachment previews */}
              {replyTo && (
                <div className="flex items-center justify-between gap-2 rounded-r-lg border-l-2 border-[#3B82F6] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]">
                  <div className="min-w-0">
                    <div className="font-bold text-[#2563EB]">
                      {t.replyingTo(replyTo.username)}
                    </div>
                    <div className="truncate text-[var(--text-secondary)]">
                      {replyTo.text}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    aria-label={t.cancel}
                    className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {imageDataUrl && (
                <div className="relative inline-block overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                  <img
                    src={imageDataUrl}
                    alt="Preview"
                    className="h-20 w-28 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setImageDataUrl(null)}
                    aria-label={t.removePhotoLabel}
                    className="absolute right-1 top-1 rounded-full bg-black/70 p-0.5 text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}

              {sharedLocation && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#3B82F6]/35 bg-[#3B82F6]/10 px-2.5 py-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 truncate font-semibold text-[var(--text-primary)]">
                    <Navigation className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                    <span className="truncate">{sharedLocation.label}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSharedLocation(null)}
                    aria-label={t.cancel}
                    className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {sharedPin && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 truncate font-semibold text-[var(--text-primary)]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                    <span className="truncate">
                      {sharedPin.fromPlace} - {sharedPin.toPlace}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSharedPin(null)}
                    aria-label={t.cancel}
                    className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Slack-style composer bar */}
              <form
                onSubmit={handleSend}
                className="flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 focus-within:border-[#3B82F6]"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={compressingImg}
                  onClick={() => fileInputRef.current?.click()}
                  title={t.attachPhoto}
                  aria-label={t.attachPhoto}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-[#3B82F6] disabled:opacity-50"
                >
                  {compressingImg ? (
                    <ImagePlus className="h-4 w-4 animate-pulse text-[#3B82F6]" />
                  ) : (
                    <Paperclip className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleAttachLocation}
                  title={t.shareLocationBtn}
                  aria-label={t.shareLocationBtn}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-[#3B82F6]"
                >
                  <Navigation className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPinPickerOpen((v) => !v)}
                  title={t.sharePinBtn}
                  aria-label={t.sharePinBtn}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-[#3B82F6]"
                >
                  <MapPin className="h-4 w-4" />
                </button>
                <input
                  ref={inputRef}
                  type="text"
                  maxLength={280}
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  placeholder={`Message #${cityName}...`}
                  className="min-w-0 flex-1 bg-transparent px-1.5 py-1 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!canSend}
                  aria-label={t.sendMessage}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
