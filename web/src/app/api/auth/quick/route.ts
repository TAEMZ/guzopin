import { NextResponse } from "next/server";
import { quickAuth } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/errors";
import { AppLang } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = await readJsonBody<{
      username?: string;
      city?: string;
      displayName?: string;
      deviceToken?: string;
      lat?: number;
      lng?: number;
      preferredLang?: AppLang;
      passphrase?: string;
    }>(req);

    const lat = typeof body.lat === "number" ? body.lat : Number(body.lat);
    const lng = typeof body.lng === "number" ? body.lng : Number(body.lng);

    const result = await quickAuth(
      body.username ?? "",
      body.city,
      body.displayName,
      body.deviceToken,
      {
        lat: Number.isFinite(lat) ? lat : undefined,
        lng: Number.isFinite(lng) ? lng : undefined,
        preferredLang: body.preferredLang,
        passphrase: body.passphrase,
      }
    );

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
