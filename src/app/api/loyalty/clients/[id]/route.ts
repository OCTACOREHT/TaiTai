import { loyaltyTransaction } from "@/lib/loyalty-transaction";
import { NextRequest, NextResponse } from "next/server";
import { validRewards } from "@/lib/rewards";
import { getLoyaltySettings } from "@/lib/loyalty-server";
import { sendPushToLoyaltyClient } from "@/lib/web-push";
import pool from "@/server/db";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    return await loyaltyTransaction(async (db) => {
      const clientRes = await db.query(
        "SELECT * FROM public.loyalty_clients WHERE id = $1 LIMIT 1",
        [id],
      );
      const stampsRes = await db.query(
        "SELECT * FROM public.loyalty_stamps WHERE client_id = $1 ORDER BY created_at DESC LIMIT 30",
        [id],
      );

      if (clientRes.rows.length === 0) {
        return NextResponse.json(
          { error: "Client introuvable." },
          { status: 404 },
        );
      }

      return NextResponse.json({
        client: clientRes.rows[0],
        stamps: stampsRes.rows,
      });
    });
  } catch (err) {
    console.error("[GET /api/loyalty/clients/[id]] Erreur:", err);
    return NextResponse.json(
      { error: "Erreur lecture client." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const updates: string[] = [];
    const params: unknown[] = [];

    if (body.reward_overrides !== undefined) {
      const settings = await getLoyaltySettings();
      if (!validRewards(body.reward_overrides, settings.stamps_required)) {
        return NextResponse.json(
          { error: "Vérifiez les paliers et les récompenses." },
          { status: 400 },
        );
      }
      params.push(JSON.stringify(body.reward_overrides));
      updates.push(`reward_overrides = $${params.length}::jsonb ||
        COALESCE((SELECT jsonb_agg(item) FROM jsonb_array_elements(reward_overrides) item
        WHERE (item->>'stamp')::int > ${Number(settings.stamps_required)}), '[]'::jsonb)`);
    }

    if (typeof body.first_name === "string" && body.first_name.trim()) {
      params.push(body.first_name.trim());
      updates.push(`first_name = $${params.length}`);
    }
    if (typeof body.last_name === "string" && body.last_name.trim()) {
      params.push(body.last_name.trim());
      updates.push(`last_name = $${params.length}`);
    }
    if (typeof body.birth_date === "string" && body.birth_date.trim()) {
      params.push(body.birth_date.trim());
      updates.push(`birth_date = $${params.length}`);
    }
    if (body.phone !== undefined) {
      params.push(body.phone ? String(body.phone).trim() : null);
      updates.push(`phone = $${params.length}`);
    }
    if (body.email !== undefined) {
      params.push(body.email ? String(body.email).trim().toLowerCase() : null);
      updates.push(`email = $${params.length}`);
    }
    if (body.status === "active" || body.status === "pending") {
      params.push(body.status);
      updates.push(`status = $${params.length}`);
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { error: "Aucune modification fournie." },
        { status: 400 },
      );
    }

    updates.push("updated_at = NOW()");
    params.push(id);

    const prevRes =
      body.status === "active"
        ? await pool.query(
            "SELECT status FROM public.loyalty_clients WHERE id = $1 LIMIT 1",
            [id],
          )
        : null;
    const wasPending = prevRes?.rows[0]?.status === "pending";

    const res = await pool.query(
      `UPDATE public.loyalty_clients SET ${updates.join(", ")} WHERE id = $${params.length} RETURNING *`,
      params,
    );

    if (res.rows.length === 0) {
      return NextResponse.json(
        { error: "Client introuvable." },
        { status: 404 },
      );
    }

    const updated = res.rows[0];
    if (wasPending && updated.status === "active") {
      await sendPushToLoyaltyClient(id, {
        title: "✅ Carte fidélité TaïTaï activée !",
        body: `Bienvenue ${updated.first_name} ! Votre carte de fidélité est maintenant active.`,
        url: `/fidelite/carte/${encodeURIComponent(updated.qr_token)}`,
        tag: `taitai-active-${id}`,
      });
    }

    return NextResponse.json({ client: updated });
  } catch (err) {
    console.error("[PATCH /api/loyalty/clients/[id]] Erreur:", err);
    return NextResponse.json(
      { error: "Erreur mise à jour client." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const res = await pool.query(
      "DELETE FROM public.loyalty_clients WHERE id = $1 RETURNING id",
      [id],
    );

    if (res.rows.length === 0) {
      return NextResponse.json(
        { error: "Client introuvable." },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("[DELETE /api/loyalty/clients/[id]] Erreur:", err);
    return NextResponse.json(
      { error: "Erreur suppression client." },
      { status: 500 },
    );
  }
}
