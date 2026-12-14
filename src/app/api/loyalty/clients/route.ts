import { NextRequest, NextResponse } from "next/server";
import { cardKeys, identityKeys } from "@/lib/loyalty-duplicates";
import { loyaltyTransaction } from "@/lib/loyalty-transaction";
import pool from "@/server/db";
import { generateQrToken, getLoyaltySettings } from "@/lib/loyalty-server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim();
    const status = (searchParams.get("status") || "").trim();

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(
        `(first_name ILIKE $${idx} OR last_name ILIKE $${idx} OR (first_name || ' ' || last_name) ILIKE $${idx} OR COALESCE(phone, '') ILIKE $${idx} OR COALESCE(email, '') ILIKE $${idx} OR qr_token ILIKE $${idx})`,
      );
    }

    if (status === "active" || status === "pending") {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const [clientsRes, settings] = await Promise.all([
      pool.query(
        `SELECT * FROM public.loyalty_clients ${whereClause} ORDER BY created_at DESC`,
        params,
      ),
      getLoyaltySettings(),
    ]);

    return NextResponse.json({
      clients: clientsRes.rows,
      settings,
    });
  } catch (err) {
    console.error("[GET /api/loyalty/clients] Erreur:", err);
    return NextResponse.json(
      { error: "Impossible de charger les clients." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const firstName = String(body.first_name || "").trim();
    const lastName = String(body.last_name || "").trim();
    const birthDate = String(body.birth_date || "").trim();
    const phone = body.phone ? String(body.phone).trim() : null;
    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    const source = body.source === "public" ? "public" : "admin";

    if (!firstName || !lastName || !birthDate) {
      return NextResponse.json(
        { error: "Prénom, nom et date de naissance sont obligatoires." },
        { status: 400 },
      );
    }

    const settings = await getLoyaltySettings();
    const status =
      source === "admin"
        ? "active"
        : settings.auto_approve
          ? "active"
          : "pending";
    const qrToken = generateQrToken();

    return await loyaltyTransaction(async (db) => {
      await db.query(
        "LOCK TABLE public.loyalty_clients IN SHARE ROW EXCLUSIVE MODE",
      );
      const cards = await db.query(
        "SELECT first_name,last_name,phone,email FROM public.loyalty_clients",
      );
      const taken = cardKeys(cards.rows);
      if (
        identityKeys(firstName + " " + lastName, phone, email).some((key) =>
          taken.has(key),
        )
      ) {
        return NextResponse.json(
          {
            error:
              "Une carte existe déjà avec ce nom complet, ce téléphone ou cet e-mail. Vérifiez la fiche existante.",
          },
          { status: 409 },
        );
      }
      const res = await db.query(
        `INSERT INTO public.loyalty_clients (first_name, last_name, birth_date, phone, email, qr_token, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
        [firstName, lastName, birthDate, phone, email, qrToken, status],
      );

      return NextResponse.json(
        { client: res.rows[0], settings },
        { status: 201 },
      );
    });
  } catch (err) {
    console.error("[POST /api/loyalty/clients] Erreur:", err);
    return NextResponse.json(
      { error: "Impossible de créer le client fidélité." },
      { status: 500 },
    );
  }
}
