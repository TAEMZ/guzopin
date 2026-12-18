import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { deleteChatMessage } from "@/lib/guzopin";
import { errorResponse } from "@/lib/errors";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser(req);
    const { id } = await context.params;
    const result = await deleteChatMessage(user, id);
    return NextResponse.json(result);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
