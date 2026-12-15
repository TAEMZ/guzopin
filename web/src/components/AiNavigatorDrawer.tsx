"use client";

import { useState, type ReactNode } from "react";
import {
  Crown,
  Database,
  Lock,
  MapPin,
  Navigation,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import {
  ApiError,
  askAiAssistant,
  type AiToolTrace,
  type AiUiAction,
} from "@/lib/api";
import type { AppLang, CityDTO } from "@/lib/types";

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
          className={
            isRoute
              ? "font-bold text-[#38BDF8]"
              : "font-bold text-[var(--text-primary)]"
          }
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
              className="rounded-lg border border-[#0EA5E9]/25 bg-[#0EA5E9]/10 px-2.5 py-1.5 text-[11.5px]"
            >
              {renderInlineFormatted(cells.join(" • "))}
            </div>
          );
        }

        const numMatch = /^(\d+)\.\s+(.*)$/.exec(line);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0EA5E9]/30 to-[#2563EB]/30 text-[10px] font-extrabold text-[#38BDF8]">
                {numMatch[1]}
              </span>
              <span className="flex-1">{renderInlineFormatted(numMatch[2])}</span>
            </div>
          );
        }

        const bulletMatch = /^[-•*]\s+(.*)$/.exec(line);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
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
              className="pt-0.5 text-[12.5px] font-extrabold text-[#38BDF8]"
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
  onClose,
  onExecuteActions,
  onOpenAuth,
  onStartProCheckout,
}: AiNavigatorDrawerProps) {
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [remaining, setRemaining] = useState<number>(10);
  const [error, setError] = useState<string | null>(null);
  const [gateType, setGateType] = useState<"auth" | "pro" | null>(null);
  const [expandedTraceIdx, setExpandedTraceIdx] = useState<number | null>(null);

  if (!open) return null;

  const quickPrompts =
    lang === "am"
      ? [
          "ከስታዲየም ወደ መገናኛ አጭር መንገድ",
          "በቅርብ ያለ ተርሚናል አሳየኝ",
          "አዲስ ቦታ ፒን ማድረግ እፈልጋለሁ",
          "የከተማ ውይይት ክፈት",
        ]
      : [
          "Shortest route from Stadium to Megenagna",
          "Find nearest terminal to me",
          "Pin a minibus spot",
          "Open City Chat",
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
          citySlug: city.slug,
          lat: gpsCoords?.[0],
          lng: gpsCoords?.[1],
          lang,
        },
        token
      );
      setRemaining(res.remaining);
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

      // Only non-map navigation actions run automatically; map actions use the colorful "Check on map" button!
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
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Transit-dispatch header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#0EA5E9] via-[#2563EB] to-[#10B981] shadow-md">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight">
                {lang === "am" ? "GuzoPin AI መሪ" : "GuzoPin AI Navigator"}
              </h2>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-300">
                <span>{city.name}</span>
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-semibold text-[#38BDF8]">
                  {remaining}/10 {lang === "am" ? "ዛሬ" : "left"}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 && (
            <div className="rounded-2xl border border-[#0EA5E9]/25 bg-gradient-to-br from-[#0EA5E9]/10 via-[var(--bg-card)] to-[#10B981]/10 p-4">
              <p className="text-xs font-semibold leading-relaxed text-[var(--text-primary)]">
                {lang === "am"
                  ? "መንገድ መፈለግ፣ ተርሚናል ማግኘት፣ ፒን መለጠፍ ወይም መተግበሪያውን መምራት እችላለሁ።"
                  : "Ask me to find shortest multi-hop routes, locate nearest terminals, pin a spot step-by-step, or open any screen."}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {quickPrompts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void handleSend(p)}
                    className="rounded-xl border border-[#0EA5E9]/35 bg-[var(--bg-card)] px-2.5 py-1.5 text-[11px] font-semibold text-[#0EA5E9] transition hover:bg-[#0EA5E9]/15"
                  >
                    {p}
                  </button>
                ))}
              </div>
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
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 shadow-sm ${
                    m.role === "user"
                      ? "rounded-br-sm bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-xs font-medium text-white"
                      : "rounded-bl-sm border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                  }`}
                >
                  {m.role === "user" ? (
                    m.content
                  ) : (
                    <FormattedAiReply text={m.content} />
                  )}

                  {/* Colorful "Check on map" CTA buttons inside AI reply */}
                  {m.role === "assistant" && mapActions.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-2">
                      {mapActions.map((act, aIdx) => (
                        <button
                          key={aIdx}
                          type="button"
                          onClick={() => onExecuteActions([act])}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#10B981] via-[#0EA5E9] to-[#2563EB] px-3 py-1.5 text-[11px] font-extrabold text-white shadow-md transition hover:brightness-110"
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
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] hover:text-[#38BDF8]"
                      >
                        <Database className="h-2.5 w-2.5 text-[#0EA5E9]" />
                        {m.toolTrace.length}{" "}
                        {m.toolTrace.length === 1 ? "DB tool" : "DB tools"} used
                      </button>
                      {expandedTraceIdx === idx && (
                        <div className="mt-1 space-y-0.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-[10px] text-[var(--text-muted)]">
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
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#0EA5E9]/25 bg-[#0EA5E9]/10 px-3 py-1.5 text-xs font-semibold text-[#38BDF8]">
              <Sparkles className="h-3.5 w-3.5 animate-pulse" />
              {lang === "am" ? "በመፈለግ ላይ..." : "Checking GuzoPin pins..."}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-[var(--text-primary)]">
              <div className="flex items-center gap-1.5 font-bold text-amber-500">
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
                  className="mt-2 rounded-lg bg-[#2563EB] px-3 py-1.5 text-[11px] font-bold text-white"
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
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#F59E0B] to-[#D97706] px-3 py-1.5 text-[11px] font-extrabold text-white"
                >
                  <Crown className="h-3.5 w-3.5" />
                  {lang === "am" ? "ወደ Pro ያሳድጉ" : "Upgrade to 1-Year Pro"}
                </button>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex items-center gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-card)] p-3"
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
            className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[#0EA5E9] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim() || remaining <= 0}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white shadow-sm hover:opacity-90 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
