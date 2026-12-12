import { NextResponse } from "next/server";
import { optionalAuthUser } from "@/lib/auth";
import { getUserProfile } from "@/lib/guzopin";
import { errorResponse } from "@/lib/errors";

export async function GET(
  req: Request,
  context: { params: Promise<{ username: string }> }
) {
  try {
    const { username } = await context.params;
    const viewer = await optionalAuthUser(req);
    const profile = await getUserProfile(username, viewer?.username);
    return NextResponse.json(profile);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
