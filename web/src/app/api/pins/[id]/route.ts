import { NextResponse } from "next/server";
import { optionalAuthUser, requireAuthUser } from "@/lib/auth";
import {
  deletePinByAuthor,
  getPinById,
  updatePinByAuthor,
} from "@/lib/guzopin";
import { errorResponse } from "@/lib/errors";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const viewer = await optionalAuthUser(req);
    const pin = await getPinById(id, viewer?.username);
    return NextResponse.json({ pin });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const user = await requireAuthUser(req);
    const body = await req.json();
    const pin = await updatePinByAuthor(id, user.username, body ?? {});
    return NextResponse.json({ pin });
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
    const { id } = await context.params;
    const user = await requireAuthUser(req);
    const res = await deletePinByAuthor(id, user.username);
    return NextResponse.json(res);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
