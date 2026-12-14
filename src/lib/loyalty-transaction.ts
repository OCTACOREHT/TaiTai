import pool from "@/server/db";
import { NextResponse } from "next/server";

type Connection = Awaited<ReturnType<typeof pool.connect>>;

function disconnected(error: unknown) {
  const code = (error as { code?: string })?.code ?? "";
  return (
    /^(08|57P0[123]|ECONNRESET|ECONNREFUSED|EPIPE|ETIMEDOUT|EAI_AGAIN|ENOTFOUND)/.test(
      code,
    ) ||
    (error instanceof Error &&
      /connection terminated|connection closed|not queryable|timeout exceeded when trying to connect/i.test(
        error.message,
      ))
  );
}

// A dropped session rolls back its open transaction. Never replay a COMMIT
// whose outcome is unknown, even if the server did not acknowledge it.
export async function loyaltyTransaction(
  run: (db: Connection) => Promise<NextResponse>,
) {
  for (let attempt = 0; ; attempt++) {
    let db: Connection | undefined;
    let committing = false;
    let broken = false;
    const onError = () => {
      broken = true;
    };
    try {
      db = await pool.connect();
      db.on("error", onError);
      await db.query("BEGIN");
      const response = await run(db);
      committing = response.ok;
      await db.query(committing ? "COMMIT" : "ROLLBACK");
      return response;
    } catch (error) {
      broken = true;
      if (!disconnected(error)) throw error;
      if (committing || attempt > 0) {
        console.error("[loyalty] Connection lost", error);
        return NextResponse.json(
          {
            error: committing
              ? "Confirmation interrompue. Vérifiez le solde et l’historique avant de réessayer."
              : "Connexion interrompue. Veuillez réessayer.",
            uncertain: committing,
          },
          { status: 503 },
        );
      }
    } finally {
      if (db) {
        db.removeListener("error", onError);
        db.release(broken);
      }
    }
  }
}
