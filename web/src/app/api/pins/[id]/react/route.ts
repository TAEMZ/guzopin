import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { reactToPin } from "@/lib/guzopin";
import { errorResponse, readJsonBody } from "@/lib/errors";
import { ReactionType } from "@/lib/types";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser(req);
    const { id } = await context.params;
    const body = await readJsonBody<{
      type?: ReactionType;
      clientRequestId?: string;
    }>(req);
    const pin = await reactToPin(
      id,
      user,
      body.type as ReactionType,
      body.clientRequestId
    );
    return NextResponse.json({ pin });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
