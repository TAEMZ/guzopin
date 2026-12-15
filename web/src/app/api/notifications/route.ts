import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import {
  getNotifications,
  markNotificationsRead,
  resolveUpdateRequestNotification,
} from "@/lib/guzopin";
import { errorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const user = await requireAuthUser(req);
    const { searchParams } = new URL(req.url);
    const markRead = searchParams.get("markRead") === "true";
    const data = await getNotifications(user.username);
    if (markRead) {
      await markNotificationsRead(user.username);
    }
    return NextResponse.json(data);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireAuthUser(req);
    let ids: string[] | undefined;
    let id: string | undefined;
    let action: "approve" | "dismiss" | undefined;
    try {
      const body = (await req.json()) as {
        ids?: string[];
        id?: string;
        action?: "approve" | "dismiss";
      };
      ids = body?.ids;
      id = body?.id;
      action = body?.action;
    } catch {
      // Allow empty PATCH body to mark all read
    }
    if (id && (action === "approve" || action === "dismiss")) {
      const result = await resolveUpdateRequestNotification(
        id,
        user.username,
        action
      );
      return NextResponse.json(result);
    }
    const result = await markNotificationsRead(user.username, ids);
    return NextResponse.json(result);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
