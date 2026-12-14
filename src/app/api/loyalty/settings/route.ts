import { NextRequest, NextResponse } from "next/server";
import { validRewards } from "@/lib/rewards";
import pool from "@/server/db";
import { getLoyaltySettings } from "@/lib/loyalty-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await getLoyaltySettings();
    return NextResponse.json(settings);
  } catch (err) {
    console.error("[GET /api/loyalty/settings] Erreur:", err);
    return NextResponse.json(
      { error: "Erreur lecture paramètres." },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const stampsRequired = Number(body.stamps_required);
    if (
      !Number.isInteger(stampsRequired) ||
      stampsRequired < 1 ||
      stampsRequired > 50 ||
      (body.rewards !== undefined &&
        !validRewards(body.rewards, stampsRequired))
    ) {
      return NextResponse.json(
        { error: "Vérifiez les numéros et les textes des récompenses." },
        { status: 400 },
      );
    }
    const birthdayMessage = String(body.birthday_message || "").trim();
    const autoApprove = Boolean(body.auto_approve);

    if (!birthdayMessage) {
      return NextResponse.json(
        { error: "Le message d'anniversaire ne peut pas être vide." },
        { status: 400 },
      );
    }

    const res = await pool.query(
      `INSERT INTO loyalty_settings (id, stamps_required, birthday_message, auto_approve, rewards, updated_at)
       VALUES ('default', $1, $2, $3, COALESCE($4::jsonb, '[]'::jsonb), NOW())
       ON CONFLICT (id) DO UPDATE SET
         rewards = COALESCE($4::jsonb, loyalty_settings.rewards),
         stamps_required = EXCLUDED.stamps_required,
         birthday_message = EXCLUDED.birthday_message,
         auto_approve = EXCLUDED.auto_approve,
         updated_at = NOW()
       RETURNING *`,
      [
        stampsRequired,
        birthdayMessage,
        autoApprove,
        JSON.stringify(body.rewards),
      ],
    );

    return NextResponse.json(res.rows[0]);
  } catch (err) {
    console.error("[PUT /api/loyalty/settings] Erreur:", err);
    return NextResponse.json(
      { error: "Impossible de sauvegarder les paramètres." },
      { status: 500 },
    );
  }
}
