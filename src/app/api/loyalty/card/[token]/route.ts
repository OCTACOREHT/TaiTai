import { NextRequest, NextResponse } from "next/server";
import pool from "@/server/db";
import {
  formatBirthdayMessage,
  getLoyaltySettings,
  isBirthdayToday,
} from "@/lib/loyalty-server";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const query = request.nextUrl.searchParams;
    if (query.has("history")) {
      const page = Number(query.get("page") ?? 0);
      if (!Number.isSafeInteger(page) || page < 0 || page > 1000000) {
        return NextResponse.json({ error: "Page invalide." }, { status: 400 });
      }
      const result = await pool.query(
        `SELECT c.gifts_count, c.stamps_count,
          (SELECT count(*)::int FROM public.loyalty_stamps WHERE client_id=c.id AND type='stamp') AS added,
          (SELECT json_agg(events ORDER BY events.created_at DESC, events.id DESC)
           FROM (SELECT id,type,created_at FROM public.loyalty_stamps
             WHERE client_id=c.id AND ($2::boolean IS FALSE OR type='gift_redeemed')
             ORDER BY created_at DESC,id DESC LIMIT 21 OFFSET $3) events) AS entries
         FROM public.loyalty_clients c WHERE c.qr_token=$1`,
        [token, query.get("history") === "gifts", page * 20],
      );
      const row = result.rows[0];
      if (!row)
        return NextResponse.json(
          { error: "Carte introuvable." },
          { status: 404 },
        );
      const entries = row.entries ?? [];
      return NextResponse.json(
        { ...row, entries: entries.slice(0, 20), hasMore: entries.length > 20 },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const [clientRes, settings] = await Promise.all([
      pool.query(
        "SELECT * FROM public.loyalty_clients WHERE qr_token = $1 LIMIT 1",
        [token],
      ),
      getLoyaltySettings(),
    ]);

    if (clientRes.rows.length === 0) {
      return NextResponse.json(
        { error: "Carte fidélité introuvable." },
        { status: 404 },
      );
    }

    const client = clientRes.rows[0];
    const stampsRes = await pool.query(
      "SELECT id, type, note, created_at FROM public.loyalty_stamps WHERE client_id = $1 ORDER BY created_at DESC LIMIT 15",
      [client.id],
    );

    const birthdayToday = isBirthdayToday(client.birth_date);

    return NextResponse.json({
      client,
      settings,
      stamps: stampsRes.rows,
      birthdayToday,
      birthdayMessage: birthdayToday
        ? formatBirthdayMessage(
            settings.birthday_message,
            client.first_name,
            client.last_name,
          )
        : null,
    });
  } catch (err) {
    console.error("[GET /api/loyalty/card/[token]] Erreur:", err);
    return NextResponse.json(
      { error: "Erreur de chargement de la carte." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const body = await request.json().catch(() => null);
  const fields = [
    "first_name",
    "last_name",
    "birth_date",
    "phone",
    "email",
  ] as const;
  const bad = (error: string, status = 400) =>
    NextResponse.json({ error }, { status });
  if (!body || fields.some((key) => typeof body[key] !== "string"))
    return bad("Informations incomplètes.");
  const { first_name, last_name, birth_date, phone, email } =
    Object.fromEntries(fields.map((k) => [k, String(body[k]).trim()]));
  if (!first_name || first_name.length > 100 || last_name.length > 100)
    return bad("Vérifiez votre prénom et votre nom.");
  const date = new Date(birth_date);
  if (
    birth_date &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(birth_date) ||
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== birth_date ||
      date.getTime() > Date.now() ||
      date.getUTCFullYear() < 1)
  )
    return bad("Date de naissance invalide.");
  if (email && (email.length > 254 || !/^\S+@[^\s@]+\.[^\s@]+$/.test(email)))
    return bad("Adresse e-mail invalide.");
  if (
    phone &&
    (phone.length > 30 ||
      !/^\+?[\d ().-]+$/.test(phone) ||
      phone.replace(/\D/g, "").length < 5)
  )
    return bad("Numéro de téléphone invalide.");
  try {
    const result = await pool.query(
      `UPDATE public.loyalty_clients SET first_name=$2,last_name=COALESCE(NULLIF($3,''),last_name),birth_date=COALESCE($4::date,birth_date),phone=$5,email=$6,updated_at=NOW()
 WHERE qr_token=$1 RETURNING first_name,last_name,birth_date::text,phone,email`,
      [
        token,
        first_name,
        last_name,
        birth_date || null,
        phone || null,
        email.toLowerCase() || null,
      ],
    );
    if (!result.rowCount) return bad("Carte introuvable.", 404);
    return NextResponse.json({ client: result.rows[0] });
  } catch {
    return bad("Envoi impossible. Réessayez plus tard.", 500);
  }
}
