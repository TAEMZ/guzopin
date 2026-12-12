import { NextResponse } from "next/server";
import { authenticateByDeviceToken, extractBearerToken } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/errors";
import {
  createSavedCommute,
  deleteSavedCommute,
  listSavedCommutes,
} from "@/lib/guzopin";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const username = searchParams.get("username") ?? "";
    const commutes = await listSavedCommutes(username);
    return NextResponse.json({ commutes });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: Request) {
  try {
    const body = await readJsonBody<{
      username?: string;
      deviceToken?: string;
      label?: string;
      fromPlace?: string;
      toPlace?: string;
      city?: string;
    }>(req);

    const token = body.deviceToken?.trim() || extractBearerToken(req);
    const user = await authenticateByDeviceToken(token, body.username);
    const commute = await createSavedCommute(user, {
      label: body.label ?? "",
      fromPlace: body.fromPlace ?? "",
      toPlace: body.toPlace ?? "",
      city: body.city,
    });
    return NextResponse.json({ commute }, { status: 201 });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") ?? "";
    const username = searchParams.get("username") ?? undefined;
    const token =
      searchParams.get("deviceToken")?.trim() || extractBearerToken(req);

    const user = await authenticateByDeviceToken(token, username);
    const result = await deleteSavedCommute(user, id);
    return NextResponse.json(result);
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
