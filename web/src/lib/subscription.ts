import crypto from "node:crypto";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import { UserDoc, resolveUserTrialAndPlan, toPublicUser } from "./auth";
import { HttpError } from "./errors";
import {
  SubscriptionCheckoutResponse,
  SubscriptionVerifyResponse,
  UserPlan,
  computeUserTier,
} from "./types";

const PRO_AMOUNT_ETB = 199;
const PRO_DURATION_MS = 365 * 24 * 60 * 60 * 1000;

export interface SubscriptionDoc {
  _id?: ObjectId;
  txRef: string;
  username: string;
  amountEtb: number;
  currency: string;
  plan: UserPlan;
  durationDays: number;
  status: "pending" | "completed" | "failed";
  mode: "chapa_testnet" | "sandbox_sim";
  checkoutUrl?: string;
  verifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export async function createProCheckout(
  user: UserDoc,
  origin: string,
  phoneNumber?: string
): Promise<SubscriptionCheckoutResponse> {
  const cleanPhone = phoneNumber?.trim();
  if (cleanPhone && !/^0[79]\d{8}$/.test(cleanPhone)) {
    throw new HttpError(
      400,
      "Phone number must be a 10-digit Ethiopian number (09xxxxxxxx or 07xxxxxxxx)"
    );
  }

  const db = await getDb();
  const subsCol = db.collection<SubscriptionDoc>("subscriptions");
  const now = new Date();
  const txRef = `gzp-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const chapaKey = process.env.CHAPA_SECRET_KEY?.trim() || "";
  const isTestnet = chapaKey.startsWith("CHASECK_TEST-");
  const chapaPhoneNumber = cleanPhone || (isTestnet ? "0900123456" : "0900123456");
  const mode: "chapa_testnet" | "sandbox_sim" = chapaKey
    ? "chapa_testnet"
    : "sandbox_sim";

  let checkoutUrl = `/?chapa_sim=${encodeURIComponent(txRef)}`;

  if (chapaKey) {
    const cleanOrigin = origin.replace(/\/+$/, "");
    const safeEmailUser =
      user.username.toLowerCase().replace(/[^a-z0-9._-]/g, "") || "commuter";
    const res = await fetch("https://api.chapa.co/v1/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${chapaKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: String(PRO_AMOUNT_ETB),
        currency: "ETB",
        email: `${safeEmailUser}@gmail.com`,
        first_name: user.username,
        last_name: "Commuter",
        phone_number: chapaPhoneNumber,
        tx_ref: txRef,
        callback_url: `${cleanOrigin}/api/subscription/verify?tx_ref=${encodeURIComponent(txRef)}`,
        return_url: `${cleanOrigin}/?chapa_sim=${encodeURIComponent(txRef)}`,
        "customization[title]": "GuzoPin 1-Year Pro",
        "customization[description]": "1-Year City Chat and Premium Trust",
        "meta[hide_receipt]": "true",
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      message?: string;
      data?: { checkout_url?: string };
    };

    if (!res.ok || data.status !== "success" || !data.data?.checkout_url) {
      throw new HttpError(
        502,
        data.message || "Failed to initialize Chapa Testnet checkout"
      );
    }
    checkoutUrl = data.data.checkout_url;
  }

  await subsCol.insertOne({
    txRef,
    username: user.username,
    amountEtb: PRO_AMOUNT_ETB,
    currency: "ETB",
    plan: "pro",
    durationDays: 365,
    status: "pending",
    mode,
    checkoutUrl,
    createdAt: now,
    updatedAt: now,
  });

  return {
    checkoutUrl,
    txRef,
    mode,
    amountEtb: PRO_AMOUNT_ETB,
  };
}

export async function verifyProSubscriptionByTxRef(
  rawTxRef: string,
  expectedUsername?: string
): Promise<SubscriptionVerifyResponse> {
  const txRef = rawTxRef.trim();
  if (!txRef) {
    throw new HttpError(400, "txRef is required");
  }

  const db = await getDb();
  const subsCol = db.collection<SubscriptionDoc>("subscriptions");
  const usersCol = db.collection<UserDoc>("users");

  const sub = await subsCol.findOne({ txRef });
  if (!sub) {
    throw new HttpError(404, "Subscription transaction not found");
  }
  if (expectedUsername && sub.username !== expectedUsername) {
    throw new HttpError(403, "Transaction does not belong to this user");
  }

  if (sub.status === "completed") {
    const existingUser = await usersCol.findOne({ username: sub.username });
    if (!existingUser) {
      throw new HttpError(404, "User not found");
    }
    return {
      verified: true,
      alreadyVerified: true,
      txRef,
      plan: "pro",
      user: toPublicUser(existingUser),
    };
  }

  const chapaKey = process.env.CHAPA_SECRET_KEY?.trim() || "";
  if (sub.mode === "chapa_testnet" && chapaKey) {
    const res = await fetch(
      `https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(txRef)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${chapaKey}`,
        },
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      message?: string;
      data?: { status?: string };
    };
    const chapaStatus = data.data?.status;
    const verifiedOk =
      res.ok && data.status === "success" && chapaStatus === "success";
    if (!verifiedOk) {
      if (chapaStatus === "failed" || chapaStatus === "cancelled") {
        await subsCol.updateOne(
          { _id: sub._id, status: "pending" },
          { $set: { status: "failed", updatedAt: new Date() } }
        );
      }
      throw new HttpError(
        402,
        data.message || "Payment not yet completed on Chapa"
      );
    }
  }

  const now = new Date();
  const transitioned = await subsCol.findOneAndUpdate(
    { _id: sub._id, status: { $ne: "completed" } },
    {
      $set: {
        status: "completed",
        verifiedAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: "before" }
  );

  if (transitioned) {
    const userDoc = await usersCol.findOne({ username: sub.username });
    if (!userDoc) {
      throw new HttpError(404, "User not found");
    }

    const currentAccess = resolveUserTrialAndPlan(userDoc, now);
    const wasProActive = currentAccess.plan === "pro";
    const baseExpiry =
      wasProActive && userDoc.proExpiresAt instanceof Date
        ? userDoc.proExpiresAt.getTime()
        : now.getTime();
    const proExpiresAt = new Date(baseExpiry + PRO_DURATION_MS);

    const shouldBoost = !userDoc.proBoostApplied;
    const nextTrustScore = Math.max(
      0,
      (userDoc.trustScore ?? 50) + (shouldBoost ? 25 : 0)
    );
    const nextTier = computeUserTier(nextTrustScore, true);

    await usersCol.updateOne(
      { _id: userDoc._id },
      {
        $set: {
          plan: "pro",
          proExpiresAt,
          proBoostApplied: true,
          trustScore: nextTrustScore,
          tier: nextTier,
          updatedAt: now,
        },
      }
    );
  }

  const updatedUser = await usersCol.findOne({ username: sub.username });
  if (!updatedUser) {
    throw new HttpError(404, "User not found");
  }

  return {
    verified: true,
    alreadyVerified: !transitioned,
    txRef,
    plan: "pro",
    user: toPublicUser(updatedUser),
  };
}
