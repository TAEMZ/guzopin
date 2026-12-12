import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { deletePushSubscription, savePushSubscription } from "@/lib/guzopin";
import { errorResponse, readJsonBody } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    const user = await requireAuthUser(req);
    const body = await readJsonBody<{
      endpoint?: string;
      keys?: {
        p256dh?: string;
        auth?: string;
      };
    }>(req);

    await savePushSubscription(user.username, {
      endpoint: body.endpoint ?? "",
      keys: {
        p256dh: body.keys?.p256dh ?? "",
        auth: body.keys?.auth ?? "",
      },
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireAuthUser(req);
    const body = await readJsonBody<{ endpoint?: string }>(req);
    const result = await deletePushSubscription(
      user.username,
      body.endpoint ?? ""
    );
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
