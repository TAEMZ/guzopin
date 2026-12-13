import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { AppReleaseInfo } from "@/lib/types";

const APK_PATH =
  process.env.GUZOPIN_APK_PATH || "/root/guzopin/releases/guzopin-latest.apk";
const GITHUB_RELEASE_URL =
  process.env.GITHUB_APK_URL ||
  "https://github.com/TAEMZ/guzopin/releases/latest";

export async function GET() {
  let available = false;
  let sizeBytes: number | null = null;
  let buildDate = new Date().toISOString();

  try {
    const stat = fs.statSync(path.resolve(APK_PATH));
    if (stat.isFile()) {
      available = true;
      sizeBytes = stat.size;
      buildDate = stat.mtime.toISOString();
    }
  } catch {
    available = false;
  }

  const info: AppReleaseInfo = {
    version: process.env.GUZOPIN_APP_VERSION || "2.0.26",
    versionCode: Number(process.env.GUZOPIN_APP_VERSION_CODE || "28"),
    buildDate,
    sizeBytes,
    downloadUrl: "/api/app/apk",
    githubReleaseUrl: GITHUB_RELEASE_URL,
    releaseNotes:
      "Phase 3: Animated splash screen, 2-leg transfer finder, live queue meter, fare check, saved commutes, pickup tags & post history.",
    available,
  };

  return NextResponse.json(info, {
    headers: { "Cache-Control": "no-cache" },
  });
}
