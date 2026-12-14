import crypto from "crypto";
import pool from "@/server/db";

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface PushSubscriptionRecord {
  endpoint: string;
  keys: PushSubscriptionKeys;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

let cachedVapidKeys: VapidKeys | null = null;
let schemaEnsured = false;

export function generateVapidKeyPair(): { publicKey: string; privateKey: string } {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  // En P-256, la clé privée brute fait toujours 32 octets (padStart au cas où un octet de tête vaut 0x00)
  const privRaw = ecdh.getPrivateKey();
  const privPadded =
    privRaw.length === 32
      ? privRaw
      : Buffer.concat([Buffer.alloc(32 - privRaw.length, 0), privRaw]);
  return {
    publicKey: ecdh.getPublicKey().toString("base64url"),
    privateKey: privPadded.toString("base64url"),
  };
}

export async function ensurePushSchema(): Promise<void> {
  if (schemaEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public.loyalty_push_subscriptions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      client_id UUID REFERENCES public.loyalty_clients(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      keys_json JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_loyalty_push_subs_client_id
      ON public.loyalty_push_subscriptions(client_id);
    ALTER TABLE public.loyalty_settings
      ADD COLUMN IF NOT EXISTS vapid_public_key TEXT,
      ADD COLUMN IF NOT EXISTS vapid_private_key TEXT;
  `);
  schemaEnsured = true;
}

export async function getVapidKeys(): Promise<VapidKeys> {
  if (cachedVapidKeys) return cachedVapidKeys;

  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:notifications@taitai.com";
  const envPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();

  if (envPublic && envPrivate) {
    cachedVapidKeys = {
      publicKey: envPublic,
      privateKey: envPrivate,
      subject,
    };
    return cachedVapidKeys;
  }

  await ensurePushSchema();

  const existing = await pool.query(
    `SELECT vapid_public_key, vapid_private_key
     FROM public.loyalty_settings
     WHERE id = 'default'
     LIMIT 1`,
  );

  if (
    existing.rows.length > 0 &&
    existing.rows[0].vapid_public_key &&
    existing.rows[0].vapid_private_key
  ) {
    cachedVapidKeys = {
      publicKey: existing.rows[0].vapid_public_key,
      privateKey: existing.rows[0].vapid_private_key,
      subject,
    };
    return cachedVapidKeys;
  }

  const generated = generateVapidKeyPair();
  const upserted = await pool.query(
    `INSERT INTO public.loyalty_settings (id, vapid_public_key, vapid_private_key)
     VALUES ('default', $1, $2)
     ON CONFLICT (id) DO UPDATE SET
       vapid_public_key = COALESCE(public.loyalty_settings.vapid_public_key, EXCLUDED.vapid_public_key),
       vapid_private_key = COALESCE(public.loyalty_settings.vapid_private_key, EXCLUDED.vapid_private_key)
     RETURNING vapid_public_key, vapid_private_key`,
    [generated.publicKey, generated.privateKey],
  );

  cachedVapidKeys = {
    publicKey: upserted.rows[0].vapid_public_key,
    privateKey: upserted.rows[0].vapid_private_key,
    subject,
  };
  return cachedVapidKeys;
}

/**
 * Crée l'en-tête JWT VAPID signé ES256 (RFC 8292).
 */
export function createVapidAuthorizationHeader(
  endpoint: string,
  vapid: VapidKeys,
): string {
  const origin = new URL(endpoint).origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;

  const pubBuf = Buffer.from(vapid.publicKey, "base64url");
  const privBuf = Buffer.from(vapid.privateKey, "base64url");
  if (pubBuf.length !== 65 || pubBuf[0] !== 0x04 || privBuf.length !== 32) {
    throw new Error("Clés VAPID P-256 invalides.");
  }

  const x = pubBuf.subarray(1, 33).toString("base64url");
  const y = pubBuf.subarray(33, 65).toString("base64url");
  const d = privBuf.toString("base64url");

  const privateKey = crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", x, y, d },
    format: "jwk",
  });

  const headerB64 = Buffer.from(
    JSON.stringify({ typ: "JWT", alg: "ES256" }),
  ).toString("base64url");
  const payloadB64 = Buffer.from(
    JSON.stringify({ aud: origin, exp, sub: vapid.subject }),
  ).toString("base64url");

  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = crypto.sign("sha256", Buffer.from(signingInput, "utf8"), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  });

  const jwt = `${signingInput}.${signature.toString("base64url")}`;
  return `vapid t=${jwt}, k=${vapid.publicKey}`;
}

/**
 * Chiffre une charge utile Web Push au format aes128gcm (RFC 8291 + RFC 8188).
 */
export function encryptWebPushPayload(
  plaintext: Buffer | string,
  userPublicKeyB64: string,
  userAuthB64: string,
  options?: { salt?: Buffer; senderPrivateKey?: Buffer },
): Buffer {
  const uaPublic = Buffer.from(userPublicKeyB64, "base64url");
  const authSecret = Buffer.from(userAuthB64, "base64url");

  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error("Clé p256dh d'abonnement invalide.");
  }
  if (authSecret.length !== 16) {
    throw new Error("Secret auth d'abonnement invalide.");
  }

  const asEcdh = crypto.createECDH("prime256v1");
  if (options?.senderPrivateKey) {
    asEcdh.setPrivateKey(options.senderPrivateKey);
  } else {
    asEcdh.generateKeys();
  }

  const asPublic = asEcdh.getPublicKey();
  const ecdhSecret = asEcdh.computeSecret(uaPublic);
  const salt = options?.salt ?? crypto.randomBytes(16);

  // RFC 8291 §3.4: key_info = "WebPush: info" || 0x00 || ua_public || as_public
  const keyInfo = Buffer.concat([
    Buffer.from("WebPush: info\0", "utf8"),
    uaPublic,
    asPublic,
  ]);
  const ikm = Buffer.from(
    crypto.hkdfSync("sha256", ecdhSecret, authSecret, keyInfo, 32),
  );

  // RFC 8188 §2.2 & §2.3
  const cek = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      ikm,
      salt,
      Buffer.from("Content-Encoding: aes128gcm\0", "utf8"),
      16,
    ),
  );
  const nonce = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      ikm,
      salt,
      Buffer.from("Content-Encoding: nonce\0", "utf8"),
      12,
    ),
  );

  const plainBuf =
    typeof plaintext === "string" ? Buffer.from(plaintext, "utf8") : plaintext;
  // Délimiteur d'enregistrement final RFC 8188 = 0x02
  const padded = Buffer.concat([plainBuf, Buffer.from([0x02])]);

  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([
    cipher.update(padded),
    cipher.final(),
    cipher.getAuthTag(),
  ]);

  // En-tête binaire aes128gcm : salt (16) || rs (4, uint32BE=4096) || idlen (1, =65) || keyid (65)
  const rsBuf = Buffer.alloc(4);
  rsBuf.writeUInt32BE(4096, 0);
  const idLenBuf = Buffer.from([asPublic.length]);

  return Buffer.concat([salt, rsBuf, idLenBuf, asPublic, encrypted]);
}

export async function sendWebPushNotification(
  subscription: PushSubscriptionRecord,
  payload: PushNotificationPayload,
): Promise<{ ok: boolean; status: number; expired?: boolean }> {
  const vapid = await getVapidKeys();
  const bodyBuffer = encryptWebPushPayload(
    JSON.stringify(payload),
    subscription.keys.p256dh,
    subscription.keys.auth,
  );
  const authorization = createVapidAuthorizationHeader(
    subscription.endpoint,
    vapid,
  );

  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Type": "application/octet-stream",
      "Content-Encoding": "aes128gcm",
      "Content-Length": String(bodyBuffer.length),
      TTL: "86400",
      Urgency: "high",
    },
    body: new Uint8Array(bodyBuffer),
    signal: AbortSignal.timeout(6000),
  });

  const expired = response.status === 404 || response.status === 410;
  if (!response.ok && !expired) {
    const errText = await response.text().catch(() => "");
    console.warn(
      `[WebPush] Échec HTTP ${response.status} sur ${subscription.endpoint}:`,
      errText.slice(0, 200),
    );
  }

  return {
    ok: response.ok,
    status: response.status,
    expired,
  };
}

export async function sendPushToLoyaltyClient(
  clientId: string,
  payload: PushNotificationPayload,
): Promise<{ sent: number; total: number }> {
  try {
    await ensurePushSchema();
    const subsRes = await pool.query(
      `SELECT id, endpoint, keys_json
       FROM public.loyalty_push_subscriptions
       WHERE client_id = $1`,
      [clientId],
    );

    if (subsRes.rows.length === 0) {
      return { sent: 0, total: 0 };
    }

    let sent = 0;
    const expiredIds: string[] = [];

    await Promise.all(
      subsRes.rows.map(
        async (row: {
          id: string;
          endpoint: string;
          keys_json: PushSubscriptionKeys | string | null;
        }) => {
        const keys =
          typeof row.keys_json === "string"
            ? JSON.parse(row.keys_json)
            : row.keys_json;
        if (!row.endpoint || !keys?.p256dh || !keys?.auth) {
          return;
        }
        try {
          const res = await sendWebPushNotification(
            {
              endpoint: row.endpoint,
              keys: { p256dh: keys.p256dh, auth: keys.auth },
            },
            payload,
          );
          if (res.ok) {
            sent += 1;
          } else if (res.expired) {
            expiredIds.push(row.id);
          }
        } catch (err) {
          console.warn("[WebPush] Erreur d'envoi:", err);
        }
      }),
    );

    if (expiredIds.length > 0) {
      await pool
        .query(
          `DELETE FROM public.loyalty_push_subscriptions WHERE id = ANY($1::uuid[])`,
          [expiredIds],
        )
        .catch(() => {});
    }

    return { sent, total: subsRes.rows.length };
  } catch (err) {
    console.warn("[WebPush] Impossible d'envoyer au client:", err);
    return { sent: 0, total: 0 };
  }
}
