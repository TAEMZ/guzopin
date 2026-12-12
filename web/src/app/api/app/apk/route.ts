import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";

const APK_PATH =
  process.env.GUZOPIN_APK_PATH || "/root/guzopin/releases/guzopin-latest.apk";

export async function GET() {
  const resolved = path.resolve(APK_PATH);

  try {
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
      throw new Error("Not a file");
    }

    const nodeStream = fs.createReadStream(resolved);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.android.package-archive",
        "Content-Disposition": 'attachment; filename="guzopin-latest.apk"',
        "Content-Length": String(stat.size),
        "Cache-Control": "no-cache",
      },
    });
  } catch {
    const fallbackUrl = process.env.GITHUB_APK_URL?.trim();
    if (fallbackUrl) {
      return NextResponse.redirect(fallbackUrl, { status: 302 });
    }
    return NextResponse.json(
      { error: "Android APK release is not available yet" },
      { status: 404, headers: { "Cache-Control": "no-cache" } }
    );
  }
}
