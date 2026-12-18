import { Db, MongoClient } from "mongodb";

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/guzopin";
const MONGODB_DB = process.env.MONGODB_DB || "guzopin";

interface MongoGlobal {
  _guzopinClientPromise?: Promise<MongoClient>;
  _guzopinIndexesPromise?: Promise<void>;
}

const g = globalThis as unknown as MongoGlobal;

export async function getClient(): Promise<MongoClient> {
  if (!g._guzopinClientPromise) {
    const client = new MongoClient(MONGODB_URI, {
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 5000,
    });
    g._guzopinClientPromise = client.connect().catch((err) => {
      g._guzopinClientPromise = undefined;
      throw err;
    });
  }
  return g._guzopinClientPromise;
}

export async function ensureIndexes(db: Db): Promise<void> {
  if (!g._guzopinIndexesPromise) {
    g._guzopinIndexesPromise = (async () => {
      await Promise.all([
        db.collection("users").createIndexes([
          { key: { username: 1 }, unique: true },
          { key: { deviceTokenHash: 1 } },
        ]),

        db.collection("pins").createIndexes([
          { key: { location: "2dsphere" } },
          { key: { expireAt: 1 }, expireAfterSeconds: 0 },
          {
            key: {
              fromPlace: "text",
              toPlace: "text",
              landmark: "text",
              searchTokens: "text",
            },
          },
          {
            key: { authorUsername: 1, clientRequestId: 1 },
            unique: true,
            partialFilterExpression: { clientRequestId: { $type: "string" } },
          },
          { key: { status: 1, score: -1 } },
          { key: { citySlug: 1, status: 1, score: -1 } },
        ]),

        db
          .collection("reactions")
          .createIndex({ pinId: 1, username: 1 }, { unique: true }),

        db.collection("follows").createIndexes([
          {
            key: { followerUsername: 1, targetType: 1, targetValue: 1 },
            unique: true,
          },
          { key: { targetType: 1, targetValue: 1 } },
        ]),

        db.collection("notifications").createIndexes([
          { key: { expireAt: 1 }, expireAfterSeconds: 0 },
          { key: { recipientUsername: 1, createdAt: -1 } },
        ]),

        db.collection("chat_messages").createIndexes([
          { key: { expireAt: 1 }, expireAfterSeconds: 0 },
          { key: { citySlug: 1, createdAt: -1 } },
        ]),

        db.collection("push_subscriptions").createIndexes([
          { key: { endpoint: 1 }, unique: true },
          { key: { username: 1 } },
        ]),

        db.collection("geocode_cache").createIndexes([
          { key: { queryKey: 1 }, unique: true },
          { key: { expireAt: 1 }, expireAfterSeconds: 0 },
        ]),

        db
          .collection("api_quotas")
          .createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }),

        db
          .collection("saved_commutes")
          .createIndex({ username: 1, createdAt: -1 }),

        db.collection("subscriptions").createIndexes([
          { key: { txRef: 1 }, unique: true },
          { key: { username: 1, createdAt: -1 } },
        ]),

        db.collection("ai_conversations").createIndexes([
          { key: { username: 1, updatedAt: -1 } },
        ]),

        db.collection("ai_messages").createIndexes([
          { key: { conversationId: 1, createdAt: 1 } },
          { key: { username: 1, conversationId: 1 } },
        ]),
      ]);
    })().catch((err) => {
      g._guzopinIndexesPromise = undefined;
      throw err;
    });
  }
  return g._guzopinIndexesPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  const db = client.db(MONGODB_DB);
  await ensureIndexes(db);
  return db;
}
