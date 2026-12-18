import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import {
  deleteAiConversation,
  getAiConversationWithMessages,
} from "@/lib/aiConversations";
import { errorResponse } from "@/lib/errors";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser(req);
    const { id } = await context.params;
    const data = await getAiConversationWithMessages(user.username, id);
    return NextResponse.json(data);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser(req);
    const { id } = await context.params;
    const result = await deleteAiConversation(user.username, id);
    return NextResponse.json(result);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
