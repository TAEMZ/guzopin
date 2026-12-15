import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { requestPinUpdate } from "@/lib/guzopin";
import { errorResponse } from "@/lib/errors";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const user = await requireAuthUser(req);
    const body = (await req.json()) as { note?: string };
    const result = await requestPinUpdate(id, user.username, body?.note ?? "");
    return NextResponse.json(result);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
