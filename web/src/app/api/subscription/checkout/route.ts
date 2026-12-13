import { NextResponse } from "next/server";
import { authenticateByDeviceToken, extractBearerToken } from "@/lib/auth";
import { HttpError, errorResponse, readJsonBody } from "@/lib/errors";
import { createProCheckout } from "@/lib/subscription";

const ETHIOPIAN_PHONE_RE = /^0[79]\d{8}$/;

export async function POST(req: Request) {
  try {
    const bearer = extractBearerToken(req);
    const body = await readJsonBody<{
      deviceToken?: string;
      phoneNumber?: string;
    }>(req).catch(() => ({} as { deviceToken?: string; phoneNumber?: string }));
    const bodyToken = !bearer ? body.deviceToken : undefined;

    const user = await authenticateByDeviceToken(bearer ?? bodyToken);

    let validatedPhoneNumber: string | undefined;
    if (body.phoneNumber !== undefined && body.phoneNumber !== null) {
      if (typeof body.phoneNumber !== "string") {
        throw new HttpError(
          400,
          "Phone number must be a 10-digit Ethiopian number (09xxxxxxxx or 07xxxxxxxx)"
        );
      }
      const rawPhone = body.phoneNumber.trim();
      if (rawPhone.length > 0) {
        if (!ETHIOPIAN_PHONE_RE.test(rawPhone)) {
          throw new HttpError(
            400,
            "Phone number must be a 10-digit Ethiopian number (09xxxxxxxx or 07xxxxxxxx)"
          );
        }
        validatedPhoneNumber = rawPhone;
      }
    }

    const PUBLIC_FALLBACK_ORIGIN =
      process.env.NEXT_PUBLIC_APP_URL ||
      "https://homedroid.tail2eb6c3.ts.net:8443";
    const forwardedHost = req.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      ?.trim();
    const forwardedProto =
      req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
    const rawOrigin =
      req.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      (forwardedHost
        ? `${forwardedProto}://${forwardedHost}`
        : new URL(req.url).origin);
    const isLocalOrigin =
      /^https?:\/\/(127\.0\.0\.1|localhost|0\.0\.0\.0)(:\d+)?$/i.test(rawOrigin);
    const origin = isLocalOrigin ? PUBLIC_FALLBACK_ORIGIN : rawOrigin;

    const checkout = await createProCheckout(user, origin, validatedPhoneNumber);
    return NextResponse.json(checkout, { status: 200 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
