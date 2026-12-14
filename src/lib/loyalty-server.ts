import crypto from "crypto";
import pool from "@/server/db";
import type { LoyaltySettings } from "@/types/loyalty";

export const DEFAULT_LOYALTY_SETTINGS: LoyaltySettings = {
  id: "default",
  stamps_required: 10,
  birthday_message:
    "Joyeux anniversaire {prenom} ! 🎉 Toute l'équipe de TaïTaï vous souhaite une merveilleuse journée. Passez nous voir pour célébrer !",
  auto_approve: true,
  updated_at: new Date().toISOString(),
};

export async function getLoyaltySettings(db = pool): Promise<LoyaltySettings> {
  const res = await db.query("SELECT * FROM loyalty_settings WHERE id = 'default' LIMIT 1");
  if (res.rows.length > 0) {
    return res.rows[0] as LoyaltySettings;
  }

  const inserted = await db.query(
    `INSERT INTO loyalty_settings (id, stamps_required, birthday_message, auto_approve)
     VALUES ('default', $1, $2, $3)
     ON CONFLICT (id) DO UPDATE SET updated_at = NOW()
     RETURNING *`,
    [
      DEFAULT_LOYALTY_SETTINGS.stamps_required,
      DEFAULT_LOYALTY_SETTINGS.birthday_message,
      DEFAULT_LOYALTY_SETTINGS.auto_approve,
    ],
  );
  return inserted.rows[0] as LoyaltySettings;
}

export function generateQrToken(): string {
  return `TT-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

export function isBirthdayToday(birthDateStr?: string | Date | null): boolean {
  if (!birthDateStr) return false;
  const dateStr =
    typeof birthDateStr === "string"
      ? birthDateStr.slice(0, 10)
      : birthDateStr.toISOString().slice(0, 10);
  const parts = dateStr.split("-");
  if (parts.length !== 3) return false;
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  const now = new Date();
  return now.getMonth() + 1 === month && now.getDate() === day;
}

export function formatBirthdayMessage(template: string, firstName: string, lastName?: string): string {
  return template
    .replace(/\{prenom\}/gi, firstName.trim())
    .replace(/\{nom\}/gi, (lastName || "").trim());
}
