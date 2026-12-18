import { NextResponse } from "next/server";
import { optionalAuthUser } from "@/lib/auth";
import { runAiAssistant, type AiChatTurn } from "@/lib/aiAssistant";
import {
  appendAiTurn,
  getAiConversationWithMessages,
} from "@/lib/aiConversations";
import { errorResponse } from "@/lib/errors";
import type { AppLang } from "@/lib/types";

function extractClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

export async function POST(req: Request) {
  try {
    const viewer = await optionalAuthUser(req);
    const body = (await req.json()) as {
      message?: string;
      history?: AiChatTurn[];
      conversationId?: string | null;
      citySlug?: string;
      lat?: number;
      lng?: number;
      lang?: AppLang;
    };

    const userMessage = (body?.message ?? "").trim();
    let history: AiChatTurn[] = Array.isArray(body?.history) ? body.history : [];

    if (viewer && body?.conversationId) {
      const existing = await getAiConversationWithMessages(
        viewer.username,
        body.conversationId
      );
      if (history.length === 0 && existing.messages.length > 0) {
        history = existing.messages.slice(-12).map((m) => ({
          role: m.role,
          content: m.content,
        }));
      }
    }

    const result = await runAiAssistant({
      ip: extractClientIp(req),
      message: userMessage,
      history,
      citySlug: body?.citySlug,
      lat: typeof body?.lat === "number" ? body.lat : undefined,
      lng: typeof body?.lng === "number" ? body.lng : undefined,
      lang: body?.lang,
      viewer,
    });

    let conversationId: string | undefined;
    let conversationTitle: string | undefined;
    if (viewer && userMessage) {
      const saved = await appendAiTurn({
        username: viewer.username,
        conversationId: body?.conversationId ?? null,
        citySlug: body?.citySlug ?? "addis-ababa",
        userMessage,
        assistantReply: result.reply,
        toolsUsed: result.toolTrace.map((t) => t.tool),
        toolTrace: result.toolTrace,
        actions: result.actions,
      });
      conversationId = saved.conversation.id;
      conversationTitle = saved.conversation.title;
    }

    return NextResponse.json({
      ...result,
      conversationId,
      conversationTitle,
    });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
