import { ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import { HttpError } from "./errors";
import type { AiActionDTO, AiConversationDTO, AiMessageDTO } from "./types";

interface AiConversationDoc {
  _id: ObjectId;
  username: string;
  citySlug: string;
  title: string;
  lastMessagePreview: string;
  messageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

interface AiMessageDoc {
  _id: ObjectId;
  conversationId: ObjectId;
  username: string;
  role: "user" | "assistant";
  content: string;
  toolsUsed?: string[];
  toolTrace?: Array<{ tool: string; summary: string }>;
  actions?: unknown[];
  createdAt: Date;
}

export function generateConversationTitle(firstMessage: string): string {
  const cleaned = firstMessage
    .replace(/\s+/g, " ")
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim();
  if (!cleaned) return "New Chat";
  if (cleaned.length <= 46) return cleaned;
  return `${cleaned.slice(0, 43).trim()}...`;
}

function toConversationDTO(doc: AiConversationDoc): AiConversationDTO {
  return {
    id: doc._id.toHexString(),
    username: doc.username,
    citySlug: doc.citySlug,
    title: doc.title,
    lastMessagePreview: doc.lastMessagePreview,
    messageCount: doc.messageCount,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toMessageDTO(doc: AiMessageDoc): AiMessageDTO {
  return {
    id: doc._id.toHexString(),
    conversationId: doc.conversationId.toHexString(),
    role: doc.role,
    content: doc.content,
    toolsUsed: doc.toolsUsed,
    toolTrace: doc.toolTrace,
    actions: doc.actions as AiActionDTO[] | undefined,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function listAiConversations(
  username: string,
  limit = 50
): Promise<AiConversationDTO[]> {
  const db = await getDb();
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const docs = await db
    .collection<AiConversationDoc>("ai_conversations")
    .find({ username: username.toLowerCase() })
    .sort({ updatedAt: -1 })
    .limit(safeLimit)
    .toArray();
  return docs.map(toConversationDTO);
}

export async function createAiConversation(
  username: string,
  citySlug = "addis-ababa",
  title = "New Chat"
): Promise<AiConversationDTO> {
  const db = await getDb();
  const now = new Date();
  const cleanTitle = title.trim().slice(0, 80) || "New Chat";
  const doc: AiConversationDoc = {
    _id: new ObjectId(),
    username: username.toLowerCase(),
    citySlug: citySlug.trim() || "addis-ababa",
    title: cleanTitle,
    lastMessagePreview: "",
    messageCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<AiConversationDoc>("ai_conversations").insertOne(doc);
  return toConversationDTO(doc);
}

export async function getAiConversationWithMessages(
  username: string,
  conversationId: string
): Promise<{ conversation: AiConversationDTO; messages: AiMessageDTO[] }> {
  if (!ObjectId.isValid(conversationId)) {
    throw new HttpError(400, "Invalid conversation ID");
  }
  const db = await getDb();
  const convId = new ObjectId(conversationId);
  const cleanUser = username.toLowerCase();
  const conv = await db
    .collection<AiConversationDoc>("ai_conversations")
    .findOne({ _id: convId, username: cleanUser });

  if (!conv) {
    throw new HttpError(404, "Conversation not found");
  }

  const msgs = await db
    .collection<AiMessageDoc>("ai_messages")
    .find({ conversationId: convId, username: cleanUser })
    .sort({ createdAt: 1, _id: 1 })
    .toArray();

  return {
    conversation: toConversationDTO(conv),
    messages: msgs.map(toMessageDTO),
  };
}

export async function appendAiTurn(params: {
  username: string;
  conversationId?: string | null;
  citySlug?: string;
  userMessage: string;
  assistantReply: string;
  toolsUsed?: string[];
  toolTrace?: Array<{ tool: string; summary: string }>;
  actions?: unknown[];
}): Promise<{
  conversation: AiConversationDTO;
  userMessage: AiMessageDTO;
  assistantMessage: AiMessageDTO;
}> {
  const db = await getDb();
  const cleanUser = params.username.toLowerCase();
  const convCol = db.collection<AiConversationDoc>("ai_conversations");
  const msgCol = db.collection<AiMessageDoc>("ai_messages");

  let conv: AiConversationDoc | null = null;
  if (params.conversationId) {
    if (!ObjectId.isValid(params.conversationId)) {
      throw new HttpError(400, "Invalid conversation ID");
    }
    conv = await convCol.findOne({
      _id: new ObjectId(params.conversationId),
      username: cleanUser,
    });
    if (!conv) {
      throw new HttpError(404, "Conversation not found");
    }
  }

  const now = new Date();
  const userTime = now;
  const assistantTime = new Date(now.getTime() + 1);
  const autoTitle = generateConversationTitle(params.userMessage);
  const preview = params.assistantReply.replace(/\s+/g, " ").trim().slice(0, 100);

  if (!conv) {
    conv = {
      _id: new ObjectId(),
      username: cleanUser,
      citySlug: params.citySlug?.trim() || "addis-ababa",
      title: autoTitle,
      lastMessagePreview: preview,
      messageCount: 2,
      createdAt: userTime,
      updatedAt: assistantTime,
    };
    await convCol.insertOne(conv);
  } else {
    const nextTitle =
      conv.title === "New Chat" || conv.messageCount === 0 ? autoTitle : conv.title;
    const nextCount = (conv.messageCount || 0) + 2;
    await convCol.updateOne(
      { _id: conv._id, username: cleanUser },
      {
        $set: {
          title: nextTitle,
          lastMessagePreview: preview,
          messageCount: nextCount,
          updatedAt: assistantTime,
        },
      }
    );
    conv = {
      ...conv,
      title: nextTitle,
      lastMessagePreview: preview,
      messageCount: nextCount,
      updatedAt: assistantTime,
    };
  }

  const userDoc: AiMessageDoc = {
    _id: new ObjectId(),
    conversationId: conv._id,
    username: cleanUser,
    role: "user",
    content: params.userMessage,
    createdAt: userTime,
  };
  const assistantDoc: AiMessageDoc = {
    _id: new ObjectId(),
    conversationId: conv._id,
    username: cleanUser,
    role: "assistant",
    content: params.assistantReply,
    toolsUsed: params.toolsUsed?.length ? params.toolsUsed : undefined,
    toolTrace: params.toolTrace?.length ? params.toolTrace : undefined,
    actions: params.actions?.length ? params.actions : undefined,
    createdAt: assistantTime,
  };

  await msgCol.insertMany([userDoc, assistantDoc]);

  return {
    conversation: toConversationDTO(conv),
    userMessage: toMessageDTO(userDoc),
    assistantMessage: toMessageDTO(assistantDoc),
  };
}

export async function deleteAiConversation(
  username: string,
  conversationId: string
): Promise<{ deleted: true; id: string }> {
  if (!ObjectId.isValid(conversationId)) {
    throw new HttpError(400, "Invalid conversation ID");
  }
  const db = await getDb();
  const convId = new ObjectId(conversationId);
  const cleanUser = username.toLowerCase();

  const res = await db
    .collection<AiConversationDoc>("ai_conversations")
    .deleteOne({ _id: convId, username: cleanUser });

  if (res.deletedCount === 0) {
    throw new HttpError(404, "Conversation not found");
  }

  await db
    .collection<AiMessageDoc>("ai_messages")
    .deleteMany({ conversationId: convId, username: cleanUser });

  return { deleted: true, id: conversationId };
}
