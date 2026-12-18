"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Compass,
  Crown,
  Database,
  History,
  Lock,
  MapPin,
  MessageSquare,
  Navigation,
  Pin,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  ApiError,
  askAiAssistant,
  deleteAiConversation,
  fetchAiConversationMessages,
  fetchAiConversations,
  type AiToolTrace,
  type AiUiAction,
} from "@/lib/api";
import type { AiConversationDTO, AppLang, CityDTO } from "@/lib/types";

interface AiMessage {
  role: "user" | "assistant";
  content: string;
  toolTrace?: AiToolTrace[];
  actions?: AiUiAction[];
}

interface AiNavigatorDrawerProps {
  open: boolean;
  city: CityDTO;
  lang: AppLang;
  gpsCoords: [number, number] | null;
  token?: string | null;
  isPro?: boolean;
  onClose: () => void;
  onExecuteActions: (actions: AiUiAction[]) => void;
  onOpenAuth?: () => void;
  onStartProCheckout?: () => void;
}

function renderInlineFormatted(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      const inner = part.slice(2, -2);
      const isRoute = inner.includes("→") || inner.includes("->");
      return (
        <strong
          key={idx}
          style={isRoute ? { color: "var(--enamel-sky)" } : undefined}
          className="font-bold"
        >
          {inner}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedAiReply({ text }: { text: string }) {
  const lines = text
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => !/^\|[\s-:|]+\|$/.test(l.trim()));

  return (
    <div className="space-y-1.5 text-xs leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (line.startsWith("|") && line.endsWith("|")) {
          const cells = line
            .slice(1, -1)
            .split("|")
            .map((c) => c.trim())
            .filter(Boolean);
          return (
            <div
              key={idx}
              style={{
                borderColor: "rgba(44, 125, 160, 0.35)",
                background: "rgba(44, 125, 160, 0.1)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-[11.5px]"
            >
              {renderInlineFormatted(cells.join(" • "))}
            </div>
          );
        }

        const numMatch = /^(\d+)\.\s+(.*)$/.exec(line);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span className="gp-ai-step">{numMatch[1]}</span>
              <span className="flex-1">{renderInlineFormatted(numMatch[2])}</span>
            </div>
          );
        }

        const bulletMatch = /^[-•*]\s+(.*)$/.exec(line);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span
                style={{ backgroundColor: "var(--enamel-pine)" }}
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
              />
              <span className="flex-1">
                {renderInlineFormatted(bulletMatch[1])}
              </span>
            </div>
          );
        }

        if (line.startsWith("#")) {
          const clean = line.replace(/^#+\s*/, "");
          return (
            <div
              key={idx}
              style={{ color: "var(--enamel-sky)" }}
              className="pt-0.5 text-[12.5px] font-extrabold"
            >
              {clean.replace(/\*\*/g, "")}
            </div>
          );
        }

        return <p key={idx}>{renderInlineFormatted(line)}</p>;
      })}
    </div>
  );
}

export function AiNavigatorDrawer({
  open,
  city,
  lang,
  gpsCoords,
  token,
  isPro = false,
  onClose,
  onExecuteActions,
  onOpenAuth,
  onStartProCheckout,
}: AiNavigatorDrawerProps) {
  const defaultLimit = isPro ? 50 : 10;
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [remaining, setRemaining] = useState<number>(defaultLimit);
  const [dailyLimit, setDailyLimit] = useState<number>(defaultLimit);
  const [error, setError] = useState<string | null>(null);
  const [gateType, setGateType] = useState<"auth" | "pro" | null>(null);
  const [expandedTraceIdx, setExpandedTraceIdx] = useState<number | null>(null);
  const [conversations, setConversations] = useState<AiConversationDTO[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadConversationList = async (autoRestoreLatest = false) => {
    if (!token) {
      setConversations([]);
      setActiveConversationId(null);
      setMessages([]);
      return;
    }
    setLoadingHistory(true);
    try {
      const res = await fetchAiConversations(token);
      const list = res.conversations ?? [];
      setConversations(list);
      if (autoRestoreLatest && list.length > 0 && !activeConversationId && messages.length === 0) {
        const detail = await fetchAiConversationMessages(list[0].id, token);
        setActiveConversationId(detail.conversation.id);
        setMessages(
          detail.messages.map((m) => ({
            role: m.role,
            content: m.content,
            toolTrace: m.toolTrace ?? [],
            actions: (m.actions as AiUiAction[] | undefined) ?? [],
          }))
        );
      }
    } catch {
      // Non-fatal
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (!token) {
      setConversations([]);
      setActiveConversationId(null);
      setMessages([]);
      return;
    }
    if (open) {
      void loadConversationList(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, token]);

  const handleSelectConversation = async (convId: string) => {
    if (!token) return;
    setLoadingHistory(true);
    setError(null);
    try {
      const detail = await fetchAiConversationMessages(convId, token);
      setActiveConversationId(detail.conversation.id);
      setMessages(
        detail.messages.map((m) => ({
          role: m.role,
          content: m.content,
          toolTrace: m.toolTrace ?? [],
          actions: (m.actions as AiUiAction[] | undefined) ?? [],
        }))
      );
      setShowHistory(false);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load chat");
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
    setError(null);
    setGateType(null);
    setShowHistory(false);
    setConfirmDeleteId(null);
  };

  const handleDeleteConversation = async (convId: string) => {
    if (!token) return;
    try {
      await deleteAiConversation(convId, token);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setMessages([]);
      }
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete chat");
    }
  };

  useEffect(() => {
    if (messages.length === 0) {
      setDailyLimit(defaultLimit);
      setRemaining(defaultLimit);
    }
  }, [defaultLimit, messages.length]);

  if (!open) return null;

  const bentoTiles =
    lang === "am"
      ? [
          {
            title: "አጭር መንገድ",
            prompt: "ከስታዲየም ወደ መገናኛ አጭር መንገድ",
            icon: Navigation,
            color: "var(--enamel-glaze)",
          },
          {
            title: "ቅርብ ተርሚናል",
            prompt: "በቅርብ ያለ ተርሚናል አሳየኝ",
            icon: Compass,
            color: "var(--enamel-pine)",
          },
          {
            title: "ቦታ ፒን አድርግ",
            prompt: "አዲስ ቦታ ፒን ማድረግ እፈልጋለሁ",
            icon: Pin,
            color: "var(--enamel-terracotta)",
          },
          {
            title: "የከተማ ውይይት",
            prompt: "የከተማ ውይይት ክፈት",
            icon: MessageSquare,
            color: "var(--enamel-cobalt)",
          },
        ]
      : [
          {
            title: "Shortest Route",
            prompt: "Shortest route from Stadium to Megenagna",
            icon: Navigation,
            color: "var(--enamel-glaze)",
          },
          {
            title: "Nearest Terminal",
            prompt: "Find nearest terminal to me",
            icon: Compass,
            color: "var(--enamel-pine)",
          },
          {
            title: "Guided Pinning",
            prompt: "Pin a minibus spot",
            icon: Pin,
            color: "var(--enamel-terracotta)",
          },
          {
            title: "Open City Chat",
            prompt: "Open City Chat",
            icon: MessageSquare,
            color: "var(--enamel-cobalt)",
          },
        ];

  const handleSend = async (textOverride?: string) => {
    const q = (textOverride ?? input).trim();
    if (!q || loading) return;

    if (!token) {
      setGateType("auth");
      setError(
        lang === "am"
          ? "AI መሪን ለመጠቀም መጀመሪያ ይግቡ።"
          : "Sign in with a @username to use AI Navigator."
      );
      return;
    }

    const nextHistory = [...messages, { role: "user" as const, content: q }];
    setMessages(nextHistory);
    if (!textOverride) setInput("");
    setError(null);
    setGateType(null);
    setLoading(true);

    try {
      const res = await askAiAssistant(
        {
          message: q,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
          conversationId: activeConversationId,
          citySlug: city.slug,
          lat: gpsCoords?.[0],
          lng: gpsCoords?.[1],
          lang,
        },
        token
      );
      setRemaining(res.remaining);
      if (typeof res.limit === "number" && res.limit > 0) {
        setDailyLimit(res.limit);
      }
      if (res.conversationId) {
        setActiveConversationId(res.conversationId);
        void loadConversationList(false);
      }
      const returnedActions = res.actions ?? [];
      setMessages([
        ...nextHistory,
        {
          role: "assistant",
          content: res.reply,
          toolTrace: res.toolTrace ?? [],
          actions: returnedActions,
        },
      ]);

      const autoNavActions = returnedActions.filter(
        (a) => a.type === "open_screen" || a.type === "switch_city"
      );
      if (autoNavActions.length > 0) {
        onExecuteActions(autoNavActions);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setGateType("auth");
      } else if (err instanceof ApiError && err.status === 403) {
        setGateType("pro");
      } else if (err instanceof ApiError && err.status === 429) {
        setRemaining(0);
      }
      setError(
        err instanceof Error ? err.message : "AI Navigator failed to respond"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="GuzoPin AI Navigator"
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Liquid-glass Mineral Dispatch Header */}
        <div className="gp-dispatch-header">
          <div className="flex items-center gap-2.5">
            <div
              style={{
                background:
                  "linear-gradient(135deg, var(--enamel-pine), var(--enamel-glaze))",
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl shadow-md"
            >
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight">
                {lang === "am" ? "GuzoPin AI መሪ" : "GuzoPin AI Navigator"}
              </h2>
              <div className="tabular-nums mt-0.5 flex items-center gap-2 text-[11px] text-slate-300">
                <span>{city.name}</span>
                <span
                  style={{ color: "var(--enamel-sky)" }}
                  className="rounded-full bg-white/10 px-1.5 py-0.5 font-semibold"
                >
                  {remaining}/{dailyLimit} {lang === "am" ? "ዛሬ" : "left"}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {token && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowHistory((v) => !v);
                    setConfirmDeleteId(null);
                  }}
                  title={lang === "am" ? "ታሪክ" : "Chat history"}
                  aria-label="Chat history"
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 text-white transition-colors ${
                    showHistory ? "bg-white/25" : "bg-white/10 hover:bg-white/20"
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleNewChat}
                  title={lang === "am" ? "አዲስ ውይይት" : "New chat"}
                  aria-label="New chat"
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-white/20"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {lang === "am" ? "አዲስ" : "New"}
                  </span>
                </button>
              </>
            )}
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

        {showHistory && (
          <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                {lang === "am" ? "የቅርብ ጊዜ ውይይቶች" : "Recent Conversations"}
              </span>
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-active)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-on-active)]"
              >
                <Plus className="h-3 w-3" />
                {lang === "am" ? "አዲስ ውይይት" : "New Chat"}
              </button>
            </div>
            {loadingHistory && conversations.length === 0 ? (
              <p className="py-3 text-center text-xs text-[var(--text-muted)]">
                {lang === "am" ? "በመጫን ላይ..." : "Loading history..."}
              </p>
            ) : conversations.length === 0 ? (
              <p className="py-3 text-center text-xs text-[var(--text-muted)]">
                {lang === "am" ? "ምንም የተቀመጠ ውይይት የለም።" : "No saved conversations yet."}
              </p>
            ) : (
              <ul className="no-scrollbar max-h-56 space-y-1.5 overflow-y-auto">
                {conversations.map((c) => {
                  const isActive = c.id === activeConversationId;
                  const confirming = confirmDeleteId === c.id;
                  return (
                    <li
                      key={c.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs transition-colors ${
                        isActive
                          ? "border-[#2C7DA0] bg-[#2C7DA0]/10"
                          : "border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleSelectConversation(c.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate font-semibold text-[var(--text-primary)]">
                          {c.title}
                        </div>
                        <div className="truncate text-[10.5px] text-[var(--text-muted)]">
                          {c.messageCount} msgs · {new Date(c.updatedAt).toLocaleDateString()}
                        </div>
                      </button>
                      {confirming ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteConversation(c.id)}
                            className="rounded-lg bg-red-600 px-2 py-1 text-[10.5px] font-bold text-white hover:bg-red-700"
                          >
                            {lang === "am" ? "አጥፋ" : "Delete"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-[var(--border-hairline)] px-2 py-1 text-[10.5px] text-[var(--text-secondary)]"
                          >
                            {lang === "am" ? "ተው" : "Cancel"}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(c.id)}
                          aria-label="Delete conversation"
                          className="shrink-0 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        <div className="relative flex flex-1 flex-col overflow-hidden">
          <div
            aria-hidden="true"
            style={{ backgroundImage: "url('/images/ai-chat-bg.png')" }}
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-[0.13] saturate-[0.85] dark:opacity-[0.18]"
          />
          <div className="no-scrollbar relative z-10 flex-1 space-y-3 overflow-y-auto p-4">
          {/* Bento Grid + Claymorphic Quick Actions Empty State */}
          {messages.length === 0 && (
            <div className="gp-bento-grid">
              <div className="gp-bento-hero">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[var(--text-primary)]">
                    {lang === "am" ? "የመንገድ መሪ" : "Transit Dispatch AI"}
                  </span>
                  <span
                    style={{ color: "var(--enamel-pine)" }}
                    className="tabular-nums text-[11px] font-bold"
                  >
                    {remaining}/{dailyLimit}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                  {lang === "am"
                    ? "አጭር መንገድ መፈለግ፣ ቅርብ ተርሚናል ማግኘት ወይም ቦታ ፒን ማድረግ።"
                    : "Real DB route hops, road-snapped pinning, and full app navigation."}
                </p>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-black/10">
                  <div
                    style={{
                      width: `${Math.max(5, Math.min(100, Math.round((remaining / Math.max(1, dailyLimit)) * 100)))}%`,
                      background:
                        "linear-gradient(90deg, var(--enamel-pine), var(--enamel-glaze))",
                    }}
                    className="h-full rounded-full"
                  />
                </div>
              </div>

              {bentoTiles.map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.title}
                    type="button"
                    onClick={() => void handleSend(tile.prompt)}
                    className="gp-clay-tile"
                  >
                    <span
                      style={{ color: tile.color }}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-black/5"
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-extrabold text-[var(--text-primary)]">
                      {tile.title}
                    </span>
                    <span className="line-clamp-1 text-[10.5px] text-[var(--text-muted)]">
                      {tile.prompt}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {messages.map((m, idx) => {
            const mapActions = (m.actions ?? []).filter(
              (a) =>
                a.type === "show_route" ||
                a.type === "focus_location" ||
                a.type === "pin_created"
            );
            return (
              <div
                key={idx}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  style={
                    m.role === "user"
                      ? {
                          background:
                            "linear-gradient(135deg, var(--enamel-cobalt), var(--enamel-glaze))",
                        }
                      : undefined
                  }
                  className={`max-w-[90%] px-3.5 py-2.5 ${
                    m.role === "user"
                      ? "rounded-2xl rounded-br-sm text-xs font-medium text-white shadow-sm"
                      : "gp-porcelain-card rounded-bl-sm text-[var(--text-primary)]"
                  }`}
                >
                  {m.role === "user" ? (
                    m.content
                  ) : (
                    <FormattedAiReply text={m.content} />
                  )}

                  {m.role === "assistant" && mapActions.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-2">
                      {mapActions.map((act, aIdx) => (
                        <button
                          key={aIdx}
                          type="button"
                          onClick={() => onExecuteActions([act])}
                          className="gp-ai-cta"
                        >
                          {act.type === "show_route" ? (
                            <>
                              <Navigation className="h-3.5 w-3.5" />
                              {lang === "am"
                                ? "ካርታ ላይ ይመልከቱ"
                                : "Check route on map"}
                            </>
                          ) : act.type === "pin_created" ? (
                            <>
                              <MapPin className="h-3.5 w-3.5" />
                              {lang === "am"
                                ? "ፒኑን ካርታ ላይ እይ"
                                : "Check pin on map"}
                            </>
                          ) : (
                            <>
                              <MapPin className="h-3.5 w-3.5" />
                              {lang === "am"
                                ? "ተርሚናሉን ካርታ ላይ እይ"
                                : "Check on map"}
                            </>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {m.role === "assistant" &&
                  m.toolTrace &&
                  m.toolTrace.length > 0 && (
                    <div className="mt-1 max-w-[90%]">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTraceIdx(
                            expandedTraceIdx === idx ? null : idx
                          )
                        }
                        className="gp-ai-trace-btn"
                      >
                        <Database
                          style={{ color: "var(--enamel-glaze)" }}
                          className="h-2.5 w-2.5"
                        />
                        {m.toolTrace.length}{" "}
                        {m.toolTrace.length === 1 ? "DB tool" : "DB tools"} used
                      </button>
                      {expandedTraceIdx === idx && (
                        <div className="gp-swiss-trace space-y-0.5 text-[10px] text-[var(--text-muted)]">
                          {m.toolTrace.map((tr, tIdx) => (
                            <div key={tIdx} className="truncate font-mono">
                              • {tr.summary}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
              </div>
            );
          })}

          {loading && (
            <div
              style={{
                borderColor: "rgba(44, 125, 160, 0.3)",
                background: "rgba(44, 125, 160, 0.1)",
                color: "var(--enamel-sky)",
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {lang === "am" ? "በመፈለግ ላይ..." : "Checking GuzoPin pins..."}
            </div>
          )}

          {error && (
            <div
              style={{
                borderColor: "rgba(196, 83, 45, 0.4)",
                background: "rgba(196, 83, 45, 0.1)",
              }}
              className="rounded-xl border p-3 text-xs text-[var(--text-primary)]"
            >
              <div
                style={{ color: "var(--enamel-terracotta)" }}
                className="flex items-center gap-1.5 font-bold"
              >
                <Lock className="h-3.5 w-3.5" />
                {error}
              </div>
              {gateType === "auth" && onOpenAuth && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth();
                  }}
                  style={{ backgroundColor: "var(--enamel-cobalt)" }}
                  className="mt-2 rounded-lg px-3 py-1.5 text-[11px] font-bold text-white"
                >
                  {lang === "am" ? "ይግቡ" : "Sign in"}
                </button>
              )}
              {gateType === "pro" && onStartProCheckout && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartProCheckout();
                  }}
                  className="gp-ai-pro-btn"
                >
                  <Crown className="h-3.5 w-3.5" />
                  {lang === "am" ? "ወደ Pro ያሳድጉ" : "Upgrade to 1-Year Pro"}
                </button>
              )}
            </div>
          )}
          </div>
        </div>

        {/* Liquid Glass Composer Dock */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="gp-liquid-dock flex items-center gap-2 p-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              lang === "am"
                ? "ለምሳሌ፡ ከቦሌ ወደ መገናኛ..."
                : "Ask anything (e.g. Stadium to Megenagna)..."
            }
            className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim() || remaining <= 0}
            style={{
              background:
                "linear-gradient(135deg, var(--enamel-cobalt), var(--enamel-glaze))",
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-white disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
