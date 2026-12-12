import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { followTarget, getFollows, unfollowTarget } from "@/lib/guzopin";
import { errorResponse, readJsonBody } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const user = await requireAuthUser(req);
    const follows = await getFollows(user.username);
    return NextResponse.json({ follows });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuthUser(req);
    const body = await readJsonBody<{
      targetType?: string;
      targetValue?: string;
    }>(req);
    const result = await followTarget(
      user.username,
      body.targetType ?? "",
      body.targetValue ?? ""
    );
    return NextResponse.json(result);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireAuthUser(req);
    const { searchParams } = new URL(req.url);
    let targetType = searchParams.get("targetType") ?? "";
    let targetValue = searchParams.get("targetValue") ?? "";

    if (!targetType || !targetValue) {
      const body = await readJsonBody<{
        targetType?: string;
        targetValue?: string;
      }>(req);
      targetType = targetType || body.targetType || "";
      targetValue = targetValue || body.targetValue || "";
    }

    const result = await unfollowTarget(user.username, targetType, targetValue);
    return NextResponse.json(result);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
