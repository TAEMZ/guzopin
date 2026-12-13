import { NextResponse } from "next/server";
import { optionalAuthUser } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/errors";
import { verifyProSubscriptionByTxRef } from "@/lib/subscription";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const txRef =
      searchParams.get("txRef") ??
      searchParams.get("tx_ref") ??
      searchParams.get("trx_ref") ??
      "";
    const authUser = await optionalAuthUser(req);
    const result = await verifyProSubscriptionByTxRef(txRef, authUser?.username);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: Request) {
  try {
    const authUser = await optionalAuthUser(req);
    const body = await readJsonBody<{ txRef?: string; tx_ref?: string }>(req);
    const txRef = body.txRef ?? body.tx_ref ?? "";
    const result = await verifyProSubscriptionByTxRef(txRef, authUser?.username);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
