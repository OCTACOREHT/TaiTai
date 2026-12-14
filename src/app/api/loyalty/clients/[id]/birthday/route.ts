import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import pool from "@/server/db";
import {
  formatBirthdayMessage,
  getLoyaltySettings,
} from "@/lib/loyalty-server";
import { sendPushToLoyaltyClient } from "@/lib/web-push";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const channel = body?.channel;

    if (channel !== "email" && channel !== "push") {
      return NextResponse.json(
        { error: "Choisissez l’envoi par e-mail ou notification push." },
        { status: 400 },
      );
    }

    const clientRes = await pool.query(
      "SELECT * FROM public.loyalty_clients WHERE id = $1 LIMIT 1",
      [id],
    );
    if (clientRes.rows.length === 0) {
      return NextResponse.json(
        { error: "Client introuvable." },
        { status: 404 },
      );
    }

    const clientRow = clientRes.rows[0];
    const settings = await getLoyaltySettings();
    const rawTemplate =
      typeof body.custom_message === "string" && body.custom_message.trim()
        ? body.custom_message.trim()
        : settings.birthday_message;

    const finalMessage = formatBirthdayMessage(
      rawTemplate,
      clientRow.first_name,
      clientRow.last_name,
    );

    if (channel === "push") {
      const pushRes = await sendPushToLoyaltyClient(id, {
        title: `🎂 Joyeux anniversaire ${clientRow.first_name} !`,
        body: finalMessage,
        url: `/fidelite/carte/${encodeURIComponent(clientRow.qr_token)}`,
        tag: `taitai-birthday-${id}`,
      });

      if (pushRes.total === 0 || pushRes.sent === 0) {
        return NextResponse.json(
          {
            error:
              "Ce client n'a pas encore activé les notifications push sur son téléphone.",
          },
          { status: 400 },
        );
      }

      const currentYear = new Date().getFullYear();
      const updatedRes = await pool.query(
        `UPDATE public.loyalty_clients
         SET last_birthday_sent_year = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [currentYear, id],
      );

      return NextResponse.json({
        ok: true,
        client: updatedRes.rows[0],
        pushSent: pushRes.sent,
      });
    }

    if (!clientRow.email) {
      return NextResponse.json(
        { error: "Aucune adresse e-mail renseignée." },
        { status: 400 },
      );
    }
    if (!process.env.RESEND_API_KEY) {
      return NextResponse.json(
        { error: "Envoi d’e-mails non configuré." },
        { status: 503 },
      );
    }
    const resend = new Resend(process.env.RESEND_API_KEY);
    const fromEmail =
      process.env.RESEND_FROM_EMAIL ||
      "TaïTaï <notifications@xn--tata-6pac.com>";
    const { error } = await resend.emails.send({
      from: fromEmail,
      to: clientRow.email,
      subject: `🎂 Joyeux anniversaire ${clientRow.first_name} ! — TaïTaï`,
      html: `
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border-radius: 16px; border: 1px solid #f3e8d9; background: #fffaf3;">
              <h2 style="color: #ea580c; margin-top: 0;">🎂 Joyeux anniversaire ${clientRow.first_name} !</h2>
              <p style="font-size: 16px; line-height: 1.6; color: #1f2937;">${finalMessage.replace(/\n/g, "<br/>")}</p>
              <p style="margin-top: 24px; font-size: 13px; color: #6b7280;">Votre carte fidélité TaïTaï vous attend — à très bientôt !</p>
            </div>
          `,
    });
    if (error) {
      return NextResponse.json(
        { error: "Le service d’envoi a refusé l’e-mail." },
        { status: 502 },
      );
    }

    // Si le client a aussi activé les notifications push, on le notifie en bonus
    await sendPushToLoyaltyClient(id, {
      title: `🎂 Joyeux anniversaire ${clientRow.first_name} !`,
      body: finalMessage,
      url: `/fidelite/carte/${encodeURIComponent(clientRow.qr_token)}`,
      tag: `taitai-birthday-${id}`,
    });

    const currentYear = new Date().getFullYear();
    const updatedRes = await pool.query(
      `UPDATE public.loyalty_clients
       SET last_birthday_sent_year = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [currentYear, id],
    );

    return NextResponse.json({
      ok: true,
      client: updatedRes.rows[0],
      emailSent: true,
    });
  } catch (err) {
    console.error("[POST /api/loyalty/clients/[id]/birthday] Erreur:", err);
    return NextResponse.json(
      { error: "Erreur lors de l'envoi du message." },
      { status: 500 },
    );
  }
}
