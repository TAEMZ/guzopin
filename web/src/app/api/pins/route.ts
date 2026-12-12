import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { CreatePinInput, createPin } from "@/lib/guzopin";
import { errorResponse, readJsonBody } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    const user = await requireAuthUser(req);
    const body = await readJsonBody<CreatePinInput>(req);
    const pin = await createPin(user, body);
    return NextResponse.json({ pin }, { status: 201 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
