import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { timingSafeEqual, createHash } from "node:crypto";
import pool from "@/server/db";
import { generateQrToken } from "@/lib/loyalty-server";
import { loyaltyTransaction } from "@/lib/loyalty-transaction";

import { cardKeys, identityKeys, mail } from "@/lib/loyalty-duplicates";

const digest = (text: string) => createHash("sha256").update(text).digest();

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const bad = (error: string, status = 400) =>
    NextResponse.json({ error }, { status });
  if (
    !Array.isArray(body?.ids) ||
    !body.ids.length ||
    body.ids.some(
      (id: unknown) =>
        typeof id !== "string" ||
        !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id),
    )
  )
    return bad("Sélection invalide.");
  const ids = Array.from(new Set<string>(body.ids));
  if (
    typeof body.email !== "string" ||
    typeof body.password !== "string" ||
    !body.password
  )
    return bad("Confirmation requise.", 403);
  try {
    const admins = await pool.query(
      `SELECT password_hash FROM public.admin_passwords WHERE lower(email)=$1
 UNION ALL SELECT password_hash FROM public.admin_users WHERE lower(email)=$1 AND active AND role IN ('admin','super_admin')`,
      [mail(body.email)],
    );
    let allowed = false;
    for (const { password_hash: hash } of admins.rows) {
      if (
        hash &&
        (/^\$2[aby]\$/.test(hash)
          ? await bcrypt.compare(body.password, hash)
          : timingSafeEqual(digest(body.password), digest(hash)))
      ) {
        allowed = true;
        break;
      }
    }
    if (!allowed) return bad("Vérifiez le mot de passe administrateur.", 403);
    return await loyaltyTransaction(async (db) => {
      const accounts = await db.query(
        "SELECT id,nom,telephone,email FROM public.clients WHERE id=ANY($1::uuid[]) AND last_login_at IS NOT NULL ORDER BY id",
        [ids],
      );
      await db.query(
        "LOCK TABLE public.loyalty_clients IN SHARE ROW EXCLUSIVE MODE",
      );
      const cards = await db.query(
        "SELECT account_id,first_name,last_name,phone,email FROM public.loyalty_clients",
      );
      const linked = new Set<string>();
      for (const card of cards.rows)
        if (card.account_id) linked.add(card.account_id);
      const taken = cardKeys(cards.rows);
      const rows = [];
      const skipped: string[] = [];
      const reasons: Record<string, string> = {};
      let existing = 0;
      const counts = new Map<string, number>();
      for (const c of accounts.rows) {
        for (const key of identityKeys(c.nom ?? "", c.telephone, c.email)) {
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      }
      for (const c of accounts.rows) {
        if (linked.has(c.id)) {
          existing++;
          continue;
        }
        const name = (c.nom ?? "").trim().replace(/\s+/g, " ");
        const email = mail(c.email);
        const keys = identityKeys(name, c.telephone, email);
        const match = keys.find((key) => taken.has(key));
        const duplicate = keys.find((key) => (counts.get(key) ?? 0) > 1);
        if (!name || match || duplicate) {
          skipped.push(c.id);
          reasons[c.id] = match
            ? match.startsWith("nom:")
              ? "Une carte existe déjà à ce nom."
              : match.startsWith("téléphone:")
                ? "Numéro déjà associé à une carte."
                : "E-mail déjà associé à une carte."
            : duplicate
              ? "Doublon dans la sélection · " + duplicate.split(":")[0]
              : "Nom manquant";
          continue;
        }
        const [first, ...rest] = name.split(" ");
        rows.push({
          account_id: c.id,
          first_name: first,
          last_name: rest.join(" "),
          phone: c.telephone?.trim() || null,
          email: email || null,
          qr_token: generateQrToken(),
        });
      }
      if (rows.length)
        await db.query(
          `INSERT INTO public.loyalty_clients(account_id,first_name,last_name,phone,email,qr_token,status)
 SELECT account_id,first_name,last_name,phone,email,qr_token,'active'
 FROM jsonb_to_recordset($1::jsonb) AS r(account_id uuid,first_name text,last_name text,phone text,email text,qr_token text)`,
          [JSON.stringify(rows)],
        );
      return NextResponse.json({
        created: rows.length,
        existing,
        skipped,
        reasons,
        missing: ids.length - accounts.rows.length,
      });
    });
  } catch (err) {
    console.error("[loyalty import]", err);
    return bad(
      "Import impossible. Aucune nouvelle opération ne sera lancée automatiquement.",
      500,
    );
  }
}
