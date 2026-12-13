import crypto from "node:crypto";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import { HttpError } from "./errors";
import {
  AppLang,
  ChatAccessInfo,
  PublicUser,
  UserPlan,
  UserTier,
  computeUserTier,
} from "./types";
import { findNearestCity, isInsideEthiopia } from "./cities";

const USERNAME_RE = /^[a-zA-Z0-9_]{3,24}$/;
export const TRIAL_DURATION_MS = 14 * 24 * 60 * 60 * 1000;

export interface UserDoc {
  _id?: ObjectId;
  username: string;
  displayName: string;
  city: string;
  preferredLang?: AppLang;
  deviceTokenHash: string;
  passphraseHash?: string;
  trustScore: number;
  tier: UserTier;
  plan?: UserPlan;
  trialEndsAt?: Date;
  proExpiresAt?: Date | null;
  points?: number;
  proBoostApplied?: boolean;
  stats: {
    pinsCreated: number;
    likesReceived: number;
    dislikesReceived: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

export function hashDeviceToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

export function hashPassphrase(username: string, passphrase: string): string {
  return crypto
    .createHash("sha256")
    .update(`guzopin:pass:${username}:${passphrase}`, "utf8")
    .digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export function resolveUserTrialAndPlan(
  doc: Pick<UserDoc, "plan" | "trialEndsAt" | "proExpiresAt" | "createdAt">,
  now = new Date()
): ChatAccessInfo {
  const createdMs = doc.createdAt instanceof Date ? doc.createdAt.getTime() : now.getTime();
  const trialEndsAtDate =
    doc.trialEndsAt instanceof Date
      ? doc.trialEndsAt
      : new Date(createdMs + TRIAL_DURATION_MS);
  const proExpiresAtDate =
    doc.proExpiresAt instanceof Date ? doc.proExpiresAt : null;

  const isProActive =
    doc.plan === "pro" &&
    proExpiresAtDate !== null &&
    now.getTime() < proExpiresAtDate.getTime();
  const isTrialActive = now.getTime() < trialEndsAtDate.getTime();
  const unlocked = isProActive || isTrialActive;

  return {
    unlocked,
    reason: isProActive ? "pro" : isTrialActive ? "trial" : "trial_expired",
    trialEndsAt: trialEndsAtDate.toISOString(),
    proExpiresAt: proExpiresAtDate ? proExpiresAtDate.toISOString() : null,
    plan: isProActive ? "pro" : "free",
  };
}

export function toPublicUser(doc: UserDoc, followersCount?: number): PublicUser {
  const access = resolveUserTrialAndPlan(doc);
  const isProActive = access.plan === "pro";
  return {
    username: doc.username,
    displayName: doc.displayName,
    city: doc.city,
    preferredLang: doc.preferredLang ?? "en",
    trustScore: Math.max(0, doc.trustScore ?? 50),
    tier: computeUserTier(Math.max(0, doc.trustScore ?? 50), isProActive),
    plan: access.plan,
    trialEndsAt: access.trialEndsAt ?? new Date(doc.createdAt.getTime() + TRIAL_DURATION_MS).toISOString(),
    proExpiresAt: access.proExpiresAt,
    chatUnlocked: access.unlocked,
    points: doc.points ?? 0,
    stats: {
      pinsCreated: doc.stats?.pinsCreated ?? 0,
      likesReceived: doc.stats?.likesReceived ?? 0,
      dislikesReceived: doc.stats?.dislikesReceived ?? 0,
    },
    ...(followersCount !== undefined ? { followersCount } : {}),
    createdAt: doc.createdAt.toISOString(),
  };
}

export interface QuickAuthOptions {
  lat?: number;
  lng?: number;
  preferredLang?: AppLang;
  passphrase?: string;
}

export async function quickAuth(
  username: string,
  city?: string,
  displayName?: string,
  providedToken?: string,
  options?: QuickAuthOptions
): Promise<{ user: PublicUser; deviceToken: string }> {
  const rawUsername = typeof username === "string" ? username.trim() : "";
  if (!USERNAME_RE.test(rawUsername)) {
    throw new HttpError(
      400,
      "Username must be 3-24 characters (letters, numbers, underscore)"
    );
  }

  const normalizedUsername = rawUsername.toLowerCase();
  const hasGps =
    typeof options?.lat === "number" &&
    typeof options?.lng === "number" &&
    Number.isFinite(options.lat) &&
    Number.isFinite(options.lng) &&
    isInsideEthiopia(options.lat, options.lng);
  const cleanCity =
    city?.trim() ||
    (hasGps ? findNearestCity(options!.lat!, options!.lng!).name : "Addis Ababa");
  const cleanDisplayName = displayName?.trim() || normalizedUsername;
  const cleanToken = providedToken?.trim();
  const preferredLang: AppLang = options?.preferredLang === "am" ? "am" : "en";
  const rawPassphrase =
    typeof options?.passphrase === "string" ? options.passphrase.trim() : "";
  if (rawPassphrase.length > 0 && rawPassphrase.length < 4) {
    throw new HttpError(400, "Passphrase must be at least 4 characters");
  }
  const cleanPassphrase = rawPassphrase.length > 0 ? rawPassphrase : undefined;

  const db = await getDb();
  const users = db.collection<UserDoc>("users");

  const existing = await users.findOne({ username: normalizedUsername });
  if (existing) {
    if (cleanToken && safeEqualHex(hashDeviceToken(cleanToken), existing.deviceTokenHash)) {
      return {
        user: toPublicUser(existing),
        deviceToken: cleanToken,
      };
    }

    if (cleanPassphrase) {
      if (!existing.passphraseHash) {
        throw new HttpError(409, "Username already claimed without a passphrase");
      }
      if (!safeEqualHex(hashPassphrase(normalizedUsername, cleanPassphrase), existing.passphraseHash)) {
        throw new HttpError(401, "Incorrect passphrase");
      }
      const newToken = crypto.randomBytes(32).toString("hex");
      const newTokenHash = hashDeviceToken(newToken);
      await users.updateOne(
        { _id: existing._id },
        { $set: { deviceTokenHash: newTokenHash, updatedAt: new Date() } }
      );
      return {
        user: toPublicUser(existing),
        deviceToken: newToken,
      };
    }

    throw new HttpError(
      409,
      existing.passphraseHash
        ? "Username already exists — enter your passphrase to log in"
        : "Username already claimed"
    );
  }

  const deviceToken = cleanToken || crypto.randomBytes(32).toString("hex");
  const deviceTokenHash = hashDeviceToken(deviceToken);
  const now = new Date();

  const newUser: UserDoc = {
    username: normalizedUsername,
    displayName: cleanDisplayName,
    city: cleanCity,
    preferredLang,
    deviceTokenHash,
    ...(cleanPassphrase
      ? { passphraseHash: hashPassphrase(normalizedUsername, cleanPassphrase) }
      : {}),
    trustScore: 50,
    tier: "New Commuter",
    plan: "free",
    trialEndsAt: new Date(now.getTime() + TRIAL_DURATION_MS),
    proExpiresAt: null,
    points: 0,
    stats: {
      pinsCreated: 0,
      likesReceived: 0,
      dislikesReceived: 0,
    },
    createdAt: now,
    updatedAt: now,
  };

  try {
    await users.insertOne(newUser);
    return {
      user: toPublicUser(newUser),
      deviceToken,
    };
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      const raced = await users.findOne({ username: normalizedUsername });
      if (raced && cleanToken && safeEqualHex(hashDeviceToken(cleanToken), raced.deviceTokenHash)) {
        return { user: toPublicUser(raced), deviceToken: cleanToken };
      }
      throw new HttpError(409, "Username already claimed");
    }
    throw err;
  }
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export async function optionalAuthUser(req: Request): Promise<UserDoc | null> {
  const token = extractBearerToken(req);
  if (!token) return null;

  const db = await getDb();
  const tokenHash = hashDeviceToken(token);
  const user = await db
    .collection<UserDoc>("users")
    .findOne({ deviceTokenHash: tokenHash });
  return user ?? null;
}

export async function authenticateByDeviceToken(
  token: string | null | undefined,
  expectedUsername?: string
): Promise<UserDoc> {
  const cleanToken = typeof token === "string" ? token.trim() : "";
  if (!cleanToken) {
    throw new HttpError(401, "Authentication required");
  }

  const db = await getDb();
  const tokenHash = hashDeviceToken(cleanToken);
  const user = await db
    .collection<UserDoc>("users")
    .findOne({ deviceTokenHash: tokenHash });
  if (!user) {
    throw new HttpError(401, "Invalid or expired device token");
  }
  if (
    expectedUsername &&
    user.username !== expectedUsername.trim().toLowerCase()
  ) {
    throw new HttpError(403, "Token does not match username");
  }
  return user;
}

export async function requireAuthUser(req: Request): Promise<UserDoc> {
  const token = extractBearerToken(req);
  return authenticateByDeviceToken(token);
}
