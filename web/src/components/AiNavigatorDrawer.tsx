"use client";

import { useState, type ReactNode } from "react";
import { Database, Send, Sparkles, X } from "lucide-react";
import {
  askAiAssistant,
  type AiToolTrace,
  type AiUiAction,
} from "@/lib/api";
import type { AppLang, CityDTO } from "@/lib/types";

interface AiMessage {
  role: "user" | "assistant";
  content: string;
  toolTrace?: AiToolTrace[];
}

interface AiNavigatorDrawerProps {
  open: boolean;
  city: CityDTO;
  lang: AppLang;
  gpsCoords: [number, number] | null;
  token?: string | null;
  onClose: () => void;
  onExecuteActions: (actions: AiUiAction[]) => void;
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
              ? "font-bold text-[#60A5FA]"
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

        // Convert accidental pipe table rows into clean bullet lines
        if (line.startsWith("|") && line.endsWith("|")) {
          const cells = line
            .slice(1, -1)
            .split("|")
            .map((c) => c.trim())
            .filter(Boolean);
          return (
            <div
              key={idx}
              className="rounded-lg border border-[#3B82F6]/25 bg-[#3B82F6]/10 px-2.5 py-1.5 text-[11.5px]"
            >
              {renderInlineFormatted(cells.join(" • "))}
            </div>
          );
        }

        const numMatch = /^(\d+)\.\s+(.*)$/.exec(line);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#2563EB]/20 text-[10px] font-bold text-[#60A5FA]">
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
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#3B82F6]" />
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
              className="pt-0.5 text-[12.5px] font-extrabold text-[#60A5FA]"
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
}: AiNavigatorDrawerProps) {
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [remaining, setRemaining] = useState<number>(10);
  const [error, setError] = useState<string | null>(null);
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

    const nextHistory = [...messages, { role: "user" as const, content: q }];
    setMessages(nextHistory);
    if (!textOverride) setInput("");
    setError(null);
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
      setMessages([
        ...nextHistory,
        {
          role: "assistant",
          content: res.reply,
          toolTrace: res.toolTrace ?? [],
        },
      ]);
      if (res.actions?.length) {
        onExecuteActions(res.actions);
      }
    } catch (err) {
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
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#2563EB] to-[#3B82F6] text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {lang === "am" ? "GuzoPin AI መሪ" : "GuzoPin AI Navigator"}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                {city.name} • {remaining}/10{" "}
                {lang === "am" ? "ዛሬ የቀረ" : "left today"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 && (
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                {lang === "am"
                  ? "መንገድ መፈለግ፣ ተርሚናል ማግኘት፣ ፒን መለጠፍ ወይም መተግበሪያውን መምራት እችላለሁ።"
                  : "Ask me to find shortest multi-hop routes, locate nearest terminals, pin a spot step-by-step, or open any screen."}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {quickPrompts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void handleSend(p)}
                    className="rounded-lg border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-[#3B82F6]/20"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${
                m.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-3.5 py-2.5 ${
                  m.role === "user"
                    ? "bg-[#2563EB] text-xs font-medium text-white"
                    : "border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                }`}
              >
                {m.role === "user" ? (
                  m.content
                ) : (
                  <FormattedAiReply text={m.content} />
                )}
              </div>

              {m.role === "assistant" &&
                m.toolTrace &&
                m.toolTrace.length > 0 && (
                  <div className="mt-1 max-w-[88%]">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTraceIdx(
                          expandedTraceIdx === idx ? null : idx
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] hover:text-[#60A5FA]"
                    >
                      <Database className="h-2.5 w-2.5 text-[#3B82F6]" />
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
          ))}

          {loading && (
            <div className="text-xs font-medium text-[var(--text-muted)]">
              {lang === "am" ? "በመፈለግ ላይ..." : "Checking GuzoPin pins..."}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
              {error}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex items-center gap-2 border-t border-[var(--border-hairline)] p-3"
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
            className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim() || remaining <= 0}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
