import { loyaltyTransaction } from "@/lib/loyalty-transaction";
import { NextRequest, NextResponse } from "next/server";
import { resolveRewards } from "@/lib/rewards";
import type { LoyaltyClient } from "@/types/loyalty";
import { getLoyaltySettings } from "@/lib/loyalty-server";
import {
  sendPushToLoyaltyClient,
  type PushNotificationPayload,
} from "@/lib/web-push";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const action = body?.action;
    if (
      ![
        "add_stamp",
        "remove_stamp",
        "redeem_gift",
        "save_gift",
        "give_saved",
      ].includes(action)
    ) {
      return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
    }
    const addedBy = body.added_by ? String(body.added_by).trim() : "Admin";
    let note = body.note ? String(body.note).trim() : null;

    let pushPayload: PushNotificationPayload | null = null;

    const response = await loyaltyTransaction(async (client) => {
      const currentRes = await client.query(
        "SELECT * FROM public.loyalty_clients WHERE id = $1 FOR UPDATE",
        [id],
      );
      if (currentRes.rows.length === 0) {
        return NextResponse.json(
          { error: "Client introuvable." },
          { status: 404 },
        );
      }

      const row = currentRes.rows[0];
      const settings = await getLoyaltySettings(client);
      let newStamps = Number(row.stamps_count) || 0;
      let newGifts = Number(row.gifts_count) || 0;
      let stampType: "stamp" | "gift_redeemed" | null = null;

      const limit = settings.stamps_required;
      const saved: NonNullable<LoyaltyClient["saved_gifts"]> =
        row.saved_gifts ?? [];
      const cycle = newGifts + saved.length + 1;
      if (newStamps >= limit && action === "add_stamp") {
        return NextResponse.json(
          {
            error:
              "Carte complète. Donnez le cadeau ou gardez-le pour plus tard avant de commencer le cycle suivant.",
            client: row,
            settings,
          },
          { status: 409 },
        );
      }
      if (
        action === "remove_stamp" &&
        newStamps === limit &&
        body.confirm_cancel !== true
      ) {
        return NextResponse.json(
          {
            error:
              "Ce retrait annulerait le cadeau en attente. Confirmez la correction dans le profil.",
            client: row,
            settings,
          },
          { status: 409 },
        );
      }
      if (action === "add_stamp") {
        newStamps += 1;
        stampType = "stamp";
      } else if (action === "remove_stamp") {
        newStamps = Math.max(0, newStamps - 1);
      } else if (action === "give_saved") {
        const index = saved.findIndex((gift) => gift.cycle === body.gift_cycle);
        if (index < 0) {
          return NextResponse.json(
            {
              error: "Ce cadeau n’est plus en attente.",
              client: row,
              settings,
            },
            { status: 409 },
          );
        }
        const [gift] = saved.splice(index, 1);
        note = `Cycle ${gift.cycle} · ${gift.text}`;
        newGifts++;
        stampType = "gift_redeemed";
      } else if (action === "redeem_gift" || action === "save_gift") {
        if (body.cycle !== undefined && body.cycle !== cycle) {
          return NextResponse.json(
            { error: "Ce cycle est déjà terminé.", client: row, settings },
            { status: 409 },
          );
        }
        if (newStamps < settings.stamps_required) {
          return NextResponse.json(
            {
              error: `Il faut ${settings.stamps_required} tampons pour valider un cadeau.`,
            },
            { status: 400 },
          );
        }
        newStamps -= limit;
        const text =
          resolveRewards(settings.rewards, row.reward_overrides, limit).find(
            (r) => r.stamp === limit,
          )?.text || "Cadeau de fidélité";
        if (action === "save_gift") {
          saved.push({ cycle, text });
        } else {
          newGifts++;
          stampType = "gift_redeemed";
          note = note ?? `Cycle ${cycle} · ${text}`;
        }
      }

      const updatedRes = await client.query(
        `UPDATE public.loyalty_clients
       SET stamps_count = $1, gifts_count = $2, saved_gifts = $4::jsonb, updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
        [newStamps, newGifts, id, JSON.stringify(saved)],
      );

      if (stampType) {
        await client.query(
          `INSERT INTO public.loyalty_stamps (client_id, type, added_by, note)
         VALUES ($1, $2, $3, $4)`,
          [id, stampType, addedBy, note],
        );
      }

      const historyRes = await client.query(
        "SELECT * FROM public.loyalty_stamps WHERE client_id = $1 ORDER BY created_at DESC LIMIT 30",
        [id],
      );

      const updatedClient = updatedRes.rows[0];
      const cardUrl = `/fidelite/carte/${encodeURIComponent(updatedClient.qr_token)}`;
      const resolvedTiers = resolveRewards(
        settings.rewards,
        updatedClient.reward_overrides,
        limit,
      );

      if (action === "add_stamp") {
        if (newStamps >= limit) {
          const finalGift =
            resolvedTiers.find((r) => r.stamp === limit)?.text ||
            "Votre cadeau";
          pushPayload = {
            title: "🎉 Carte complète chez TaïTaï !",
            body: `Bravo ${updatedClient.first_name} (${newStamps}/${limit} tampons) ! ${finalGift} vous attend.`,
            url: cardUrl,
            tag: `taitai-stamp-${id}`,
          };
        } else {
          const tier = resolvedTiers.find((r) => r.stamp === newStamps);
          pushPayload = {
            title: tier
              ? `🎁 Palier ${newStamps}/${limit} débloqué !`
              : `✓ +1 Tampon TaïTaï (${newStamps}/${limit})`,
            body: tier
              ? `Récompense débloquée : ${tier.text} !`
              : `Merci de votre visite ${updatedClient.first_name} ! Plus que ${limit - newStamps} tampon(s) avant la carte complète.`,
            url: cardUrl,
            tag: `taitai-stamp-${id}`,
          };
        }
      } else if (action === "redeem_gift" || action === "give_saved") {
        pushPayload = {
          title: "🎁 Cadeau remis — TaïTaï",
          body: `Merci pour votre fidélité ${updatedClient.first_name} ! Profitez bien de votre récompense.`,
          url: cardUrl,
          tag: `taitai-gift-${id}`,
        };
      } else if (action === "save_gift") {
        pushPayload = {
          title: "🎁 Cadeau réservé — TaïTaï",
          body: `Votre cadeau du cycle ${cycle} est gardé de côté. Nouveau cycle démarré !`,
          url: cardUrl,
          tag: `taitai-gift-${id}`,
        };
      }

      return NextResponse.json({
        client: updatedClient,
        stamps: historyRes.rows,
        settings,
      });
    });

    if (pushPayload) {
      await sendPushToLoyaltyClient(id, pushPayload);
    }

    return response;
  } catch (err) {
    console.error("[POST /api/loyalty/clients/[id]/stamps] Erreur:", err);
    return NextResponse.json(
      { error: "Erreur lors de la mise à jour des tampons." },
      { status: 500 },
    );
  }
}
