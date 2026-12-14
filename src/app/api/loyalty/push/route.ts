import { NextRequest, NextResponse } from "next/server";
import pool from "@/server/db";
import {
  ensurePushSchema,
  getVapidKeys,
  sendWebPushNotification,
} from "@/lib/web-push";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const vapid = await getVapidKeys();
    const endpoint = request.nextUrl.searchParams.get("endpoint")?.trim();
    const clientId = request.nextUrl.searchParams.get("client_id")?.trim();

    let subscribed = false;
    if (endpoint) {
      await ensurePushSchema();
      const res = clientId
        ? await pool.query(
            `SELECT 1 FROM public.loyalty_push_subscriptions
             WHERE endpoint = $1 AND client_id = $2
             LIMIT 1`,
            [endpoint, clientId],
          )
        : await pool.query(
            `SELECT 1 FROM public.loyalty_push_subscriptions
             WHERE endpoint = $1
             LIMIT 1`,
            [endpoint],
          );
      subscribed = res.rows.length > 0;
    }

    return NextResponse.json({
      publicKey: vapid.publicKey,
      subscribed,
    });
  } catch (err) {
    console.error("[GET /api/loyalty/push] Erreur:", err);
    return NextResponse.json(
      { error: "Impossible de charger la configuration push." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const endpoint = String(body.endpoint || "").trim();
    const keys = body.keys || null;
    const clientId = body.client_id ? String(body.client_id).trim() : null;
    const qrToken = body.qr_token ? String(body.qr_token).trim() : null;
    const sendWelcome = body.send_welcome === true;
    const sendTest = body.send_test === true;

    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      return NextResponse.json(
        { error: "Abonnement push incomplet (endpoint et clés requis)." },
        { status: 400 },
      );
    }

    await ensurePushSchema();

    await pool.query(
      `INSERT INTO public.loyalty_push_subscriptions (client_id, endpoint, keys_json)
       VALUES ($1, $2, $3)
       ON CONFLICT (endpoint) DO UPDATE SET
         client_id = COALESCE(EXCLUDED.client_id, public.loyalty_push_subscriptions.client_id),
         keys_json = EXCLUDED.keys_json`,
      [clientId, endpoint, JSON.stringify({ p256dh: keys.p256dh, auth: keys.auth })],
    );

    let pushSent = false;
    if (sendWelcome || sendTest) {
      const targetUrl = qrToken
        ? `/fidelite/carte/${encodeURIComponent(qrToken)}`
        : "/fidelite/carte";
      const result = await sendWebPushNotification(
        {
          endpoint,
          keys: { p256dh: keys.p256dh, auth: keys.auth },
        },
        sendTest
          ? {
              title: "🔔 Test notification TaïTaï",
              body: "Vos notifications de carte fidélité fonctionnent parfaitement !",
              url: targetUrl,
              tag: "taitai-loyalty-test",
            }
          : {
              title: "✅ Notifications activées — TaïTaï",
              body: "Vous serez prévenu(e) à chaque nouveau tampon et récompense !",
              url: targetUrl,
              tag: "taitai-loyalty-welcome",
            },
      );

      if (result.expired) {
        await pool.query(
          `DELETE FROM public.loyalty_push_subscriptions WHERE endpoint = $1`,
          [endpoint],
        );
        return NextResponse.json(
          {
            error: "Abonnement expiré sur l'appareil, nouvel abonnement requis.",
            expired: true,
          },
          { status: 410 },
        );
      }
      pushSent = result.ok;
    }

    return NextResponse.json({ ok: true, pushSent });
  } catch (err) {
    console.error("[POST /api/loyalty/push] Erreur:", err);
    return NextResponse.json(
      { error: "Erreur lors de l'enregistrement des notifications." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const endpoint = String(body.endpoint || "").trim();
    if (!endpoint) {
      return NextResponse.json({ error: "Endpoint requis." }, { status: 400 });
    }
    await ensurePushSchema();
    await pool.query(
      `DELETE FROM public.loyalty_push_subscriptions WHERE endpoint = $1`,
      [endpoint],
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/loyalty/push] Erreur:", err);
    return NextResponse.json(
      { error: "Erreur désactivation notification." },
      { status: 500 },
    );
  }
}
