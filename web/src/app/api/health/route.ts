import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { ensureSeeded } from "@/lib/guzopin";
import { errorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    await ensureSeeded();

    const collections = [
      "users",
      "pins",
      "reactions",
      "follows",
      "notifications",
      "geocode_cache",
      "api_quotas",
    ];

    const indexCounts = await Promise.all(
      collections.map(async (name) => {
        const idxs = await db.collection(name).indexes();
        return idxs.length;
      })
    );

    const totalIndexes = indexCounts.reduce((acc, n) => acc + n, 0);

    return NextResponse.json({
      ok: true,
      db: db.databaseName,
      totalIndexes,
      collections: collections.length,
    });
  } catch (err) {
    const { body, status } = errorResponse(err);
    return NextResponse.json(body, { status });
  }
}
