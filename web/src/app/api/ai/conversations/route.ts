import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import {
  createAiConversation,
  listAiConversations,
} from "@/lib/aiConversations";
import { errorResponse, readJsonBody } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const user = await requireAuthUser(req);
    const { searchParams } = new URL(req.url);
    const limitParam = searchParams.get("limit");
    const limit = limitParam !== null ? Number(limitParam) : 50;
    const conversations = await listAiConversations(
      user.username,
      Number.isFinite(limit) ? limit : 50
    );
    return NextResponse.json({ conversations });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuthUser(req);
    const body = await readJsonBody<{ citySlug?: string; title?: string }>(req);
    const conversation = await createAiConversation(
      user.username,
      body.citySlug,
      body.title
    );
    return NextResponse.json({ conversation }, { status: 201 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
