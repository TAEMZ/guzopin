import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { listChatMessages, postChatMessage } from "@/lib/guzopin";
import { errorResponse, readJsonBody } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const citySlug = searchParams.get("city") ?? searchParams.get("citySlug") ?? "addis-ababa";
    const limitParam = searchParams.get("limit");
    const limit = limitParam !== null ? Number(limitParam) : 40;

    const messages = await listChatMessages(citySlug, Number.isFinite(limit) ? limit : 40);
    return NextResponse.json({ messages, count: messages.length, citySlug });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuthUser(req);
    const body = await readJsonBody<{
      citySlug?: string;
      city?: string;
      message?: string;
      pinId?: string | null;
    }>(req);

    const citySlug = body.citySlug ?? body.city ?? "addis-ababa";
    const message = await postChatMessage(user, citySlug, body.message ?? "", body.pinId);
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
