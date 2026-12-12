import { NextResponse } from "next/server";
import { geocodeQuery } from "@/lib/geocode";
import { errorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q") ?? "";
    const results = await geocodeQuery(q);
    return NextResponse.json({ results });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
