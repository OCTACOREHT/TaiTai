import { NextResponse } from "next/server";
import pool from "@/server/db";
import { getLoyaltySettings } from "@/lib/loyalty-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [
      settings,
      countsRes,
      stampsCountRes,
      todayBirthdaysRes,
      recentClientsRes,
      recentStampsRes,
    ] = await Promise.all([
      getLoyaltySettings(),
      pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'active')::int AS active_clients,
          COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_clients,
          COALESCE(SUM(gifts_count), 0)::int AS total_gifts
        FROM public.loyalty_clients
      `),
      pool.query(`
        SELECT COUNT(*) FILTER (WHERE type = 'stamp')::int AS total_stamps
        FROM public.loyalty_stamps
      `),
      pool.query(`
        SELECT *
        FROM public.loyalty_clients
        WHERE EXTRACT(MONTH FROM birth_date) = EXTRACT(MONTH FROM CURRENT_DATE)
          AND EXTRACT(DAY FROM birth_date) = EXTRACT(DAY FROM CURRENT_DATE)
        ORDER BY first_name ASC
      `),
      pool.query(`
        SELECT *
        FROM public.loyalty_clients
        ORDER BY created_at DESC
        LIMIT 8
      `),
      pool.query(`
        SELECT ls.*, lc.first_name, lc.last_name
        FROM public.loyalty_stamps ls
        JOIN public.loyalty_clients lc ON lc.id = ls.client_id
        ORDER BY ls.created_at DESC
        LIMIT 10
      `),
    ]);

    const counts = countsRes.rows[0] || { active_clients: 0, pending_clients: 0, total_gifts: 0 };
    const stampsCount = stampsCountRes.rows[0] || { total_stamps: 0 };

    return NextResponse.json({
      totalClients: counts.active_clients,
      pendingClients: counts.pending_clients,
      totalStamps: stampsCount.total_stamps,
      totalGifts: counts.total_gifts,
      todayBirthdays: todayBirthdaysRes.rows,
      recentClients: recentClientsRes.rows,
      recentStamps: recentStampsRes.rows,
      settings,
    });
  } catch (err) {
    console.error("[GET /api/loyalty/dashboard] Erreur:", err);
    return NextResponse.json(
      { error: "Impossible de charger le tableau de bord fidélité." },
      { status: 500 },
    );
  }
}
