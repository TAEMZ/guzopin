import { NextResponse } from "next/server";
import { optionalAuthUser } from "@/lib/auth";
import { getPinById } from "@/lib/guzopin";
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
