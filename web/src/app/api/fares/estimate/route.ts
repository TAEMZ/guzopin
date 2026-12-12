import { NextResponse } from "next/server";
import { estimateCorridorFare } from "@/lib/guzopin";
import { errorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const citySlug = searchParams.get("city") ?? searchParams.get("citySlug") ?? "addis-ababa";
    const from = searchParams.get("from") ?? "";
    const to = searchParams.get("to") ?? "";
    const transportType = searchParams.get("type") ?? searchParams.get("transportType") ?? undefined;

    const estimate = await estimateCorridorFare(citySlug, from, to, transportType);
    return NextResponse.json(estimate);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
