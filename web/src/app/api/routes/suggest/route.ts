import { NextResponse } from "next/server";
import { optionalAuthUser } from "@/lib/auth";
import { suggestRoutes } from "@/lib/guzopin";
import { errorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const from = searchParams.get("from") ?? "";
    const to = searchParams.get("to") ?? "";
    const city = searchParams.get("city") ?? searchParams.get("citySlug") ?? undefined;
    const viewer = await optionalAuthUser(req);
    const result = await suggestRoutes(from, to, viewer?.username, city);
    return NextResponse.json(result);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
