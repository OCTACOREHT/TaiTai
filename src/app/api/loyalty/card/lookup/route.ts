import { NextRequest, NextResponse } from "next/server";
import pool from "@/server/db";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    if (body.account) {
      const { id, email, telephone } = body.account;
      if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) {
        return NextResponse.json(
          { error: "Compte invalide." },
          { status: 400 },
        );
      }
      // Normalize Haitian local numbers and their +509 / 00509 equivalents.
      const phoneKey = (column: string) =>
        `regexp_replace(regexp_replace(coalesce(${column}, ''), '[^0-9]', '', 'g'), '^(00)?509([0-9]{8})$', '\\2')`;
      const result = await pool.query(
        `WITH account AS (
          SELECT id,lower(trim(email)) AS mail, ${phoneKey("telephone")} AS tel
          FROM public.clients WHERE id=$1 AND coalesce(email,'')=$2 AND coalesce(telephone,'')=$3
        ), cards AS (
          SELECT account_id,qr_token,created_at,lower(trim(email)) AS mail,${phoneKey("phone")} AS tel
          FROM public.loyalty_clients
        )
        SELECT cards.qr_token, cards.created_at, cards.account_id IS NULL AND ((cards.mail<>'' AND account.mail<>'' AND cards.mail<>account.mail)
          OR (length(cards.tel)>=8 AND length(account.tel)>=8 AND cards.tel<>account.tel)) AS conflict
          FROM cards JOIN account ON cards.account_id=account.id OR
          (cards.account_id IS NULL AND NOT EXISTS (SELECT 1 FROM cards linked WHERE linked.account_id=account.id) AND (
          (account.mail <> '' AND cards.mail = account.mail)
          OR (length(account.tel)>=8 AND cards.tel=account.tel)))
        LIMIT 2`,
        [id, email ?? "", telephone ?? ""],
      );
      if (body.badgeOnly) {
        const card =
          result.rows.length === 1 && !result.rows[0].conflict
            ? result.rows[0]
            : null;
        const age = card
          ? Date.now() - new Date(card.created_at).getTime()
          : -1;
        const remaining = age >= 0 ? Math.max(0, 30 * 86400000 - age) : 0;
        return NextResponse.json(
          { remaining },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      }
      return NextResponse.json(
        {
          qr_token:
            result.rows.length === 1 && !result.rows[0].conflict
              ? result.rows[0].qr_token
              : null,
          ambiguous: result.rows.length > 1 || !!result.rows[0]?.conflict,
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const identifier = String(body.identifier || "").trim();
    const firstName = String(body.first_name || "").trim();
    const lastName = String(body.last_name || "").trim();
    const birthDate = String(body.birth_date || "").trim();

    if (identifier) {
      const normalized = identifier.toLowerCase();
      const digitsOnly = identifier.replace(/\D/g, "");

      const res = await pool.query(
        `SELECT qr_token, first_name, last_name
         FROM public.loyalty_clients
         WHERE UPPER(qr_token) = UPPER($1)
            OR LOWER(COALESCE(email, '')) = $2
            OR ($3 <> '' AND REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') = $3)
         ORDER BY created_at DESC
         LIMIT 1`,
        [identifier, normalized, digitsOnly],
      );

      if (res.rows.length > 0) {
        return NextResponse.json({ qr_token: res.rows[0].qr_token });
      }
    }

    if (firstName && lastName && birthDate) {
      const res = await pool.query(
        `SELECT qr_token
         FROM public.loyalty_clients
         WHERE LOWER(first_name) = LOWER($1)
           AND LOWER(last_name) = LOWER($2)
           AND birth_date = $3
         ORDER BY created_at DESC
         LIMIT 1`,
        [firstName, lastName, birthDate],
      );

      if (res.rows.length > 0) {
        return NextResponse.json({ qr_token: res.rows[0].qr_token });
      }
    }

    return NextResponse.json(
      { error: "Aucune carte fidélité trouvée avec ces informations." },
      { status: 404 },
    );
  } catch (err) {
    console.error("[POST /api/loyalty/card/lookup] Erreur:", err);
    return NextResponse.json(
      { error: "Erreur lors de la recherche." },
      { status: 500 },
    );
  }
}
