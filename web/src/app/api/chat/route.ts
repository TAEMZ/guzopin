import { NextResponse } from "next/server";
import {
  optionalAuthUser,
  requireAuthUser,
  resolveUserTrialAndPlan,
} from "@/lib/auth";
import { listChatMessages, postChatMessage } from "@/lib/guzopin";
import { errorResponse, readJsonBody } from "@/lib/errors";
import { ChatAccessInfo } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const citySlug = searchParams.get("city") ?? searchParams.get("citySlug") ?? "addis-ababa";
    const limitParam = searchParams.get("limit");
    const limit = limitParam !== null ? Number(limitParam) : 40;

    const [messages, user] = await Promise.all([
      listChatMessages(citySlug, Number.isFinite(limit) ? limit : 40),
      optionalAuthUser(req),
    ]);

    const chatAccess: ChatAccessInfo = user
      ? resolveUserTrialAndPlan(user)
      : {
          unlocked: false,
          reason: "unauthenticated",
          trialEndsAt: null,
          proExpiresAt: null,
          plan: "free",
        };

    return NextResponse.json({
      messages,
      count: messages.length,
      citySlug,
      chatAccess,
    });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuthUser(req);
    const body = await readJsonBody<{
      citySlug?: string;
      city?: string;
      message?: string;
      pinId?: string | null;
      sharedPinId?: string | null;
      replyToId?: string | null;
      imageDataUrl?: string | null;
      mentions?: string[];
      sharedLocation?: { lat: number; lng: number; label: string } | null;
    }>(req);

    const citySlug = body.citySlug ?? body.city ?? "addis-ababa";
    const message = await postChatMessage(user, citySlug, body.message ?? "", {
      pinId: body.pinId,
      sharedPinId: body.sharedPinId,
      replyToId: body.replyToId,
      imageDataUrl: body.imageDataUrl,
      mentions: body.mentions,
      sharedLocation: body.sharedLocation,
    });
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
