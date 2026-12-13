import { NextResponse } from "next/server";
import { authenticateByDeviceToken, extractBearerToken } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/errors";
import { createProCheckout } from "@/lib/subscription";

export async function POST(req: Request) {
  try {
    const bearer = extractBearerToken(req);
    let bodyToken: string | undefined;
    if (!bearer) {
      const body = await readJsonBody<{ deviceToken?: string }>(req).catch(
        () => ({} as { deviceToken?: string })
      );
      bodyToken = body.deviceToken;
    }

    const user = await authenticateByDeviceToken(bearer ?? bodyToken);
    const origin =
      req.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      new URL(req.url).origin;

    const checkout = await createProCheckout(user, origin);
    return NextResponse.json(checkout, { status: 200 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
