"use client";

import CardInfo from "@/components/loyalty/CardInfo";
import CardHistory from "@/components/loyalty/CardHistory";
import { StampGrid } from "@/components/loyalty/Rewards";
import dynamic from "next/dynamic";
import { resolveRewards } from "@/lib/rewards";
import {
  ensureServiceWorkerReady,
  urlBase64ToUint8Array,
  usePwaInstall,
} from "@/lib/pwa-install";
import type {
  LoyaltyClient,
  LoyaltySettings,
  LoyaltyStamp,
} from "@/types/loyalty";
import {
  Award,
  Bell,
  BellRing,
  Cake,
  CheckCircle2,
  Download,
  ExternalLink,
  Gift,
  Loader2,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

// Three.js est chargé uniquement côté navigateur
const LoyaltyCard3D = dynamic(
  () => import("@/components/loyalty/LoyaltyCard3D"),
  {
    ssr: false,
    loading: () => (
      <div className="flex aspect-[1.45] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    ),
  },
);

interface CardResponse {
  client: LoyaltyClient;
  settings: LoyaltySettings;
  stamps: LoyaltyStamp[];
  birthdayToday: boolean;
  birthdayMessage: string | null;
}

function keysMatch(existing: ArrayBuffer | null, expected: Uint8Array): boolean {
  if (!existing) return false;
  const a = new Uint8Array(existing);
  if (a.length !== expected.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== expected[i]) return false;
  }
  return true;
}

export default function DigitalLoyaltyCardPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const previousAccount = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (authLoading) return;
    const account = user?.id ?? null;
    if (
      previousAccount.current !== undefined &&
      previousAccount.current !== account
    ) {
      router.replace(account ? "/fidelite/carte" : "/");
    }
    previousAccount.current = account;
  }, [authLoading, user, router]);

  const params = useParams<{ token: string }>();
  const token = params?.token || "";

  const { canNativePrompt, isInstalled, platform, triggerInstall } =
    usePwaInstall();

  const [data, setData] = useState<CardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("");
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  const [vapidPublicKey, setVapidPublicKey] = useState<string>(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "",
  );
  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [isPushSubscribed, setIsPushSubscribed] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string>("");

  const loadCard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/loyalty/card/${encodeURIComponent(token)}`,
        {
          cache: "no-store",
        },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Carte introuvable.");
      setData(json);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Impossible de charger la carte.",
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setOrigin(window.location.origin);
    if (!window.localStorage.getItem("taitai_user_id") && token) {
      window.localStorage.setItem("taitai-loyalty-token", token);
    }

    if ("Notification" in window) {
      setNotifPermission(Notification.permission);
    } else {
      setNotifPermission("unsupported");
    }
  }, [token]);

  useEffect(() => {
    loadCard();
  }, [loadCard]);

  const fetchVapidKey = useCallback(async (): Promise<string> => {
    if (vapidPublicKey) return vapidPublicKey;
    const res = await fetch("/api/loyalty/push", { cache: "no-store" });
    const json = await res.json();
    if (!res.ok || !json.publicKey) {
      throw new Error(
        json.error || "Clé serveur de notifications indisponible.",
      );
    }
    setVapidPublicKey(json.publicKey);
    return json.publicKey as string;
  }, [vapidPublicKey]);

  const subscribeDeviceToPush = useCallback(
    async (
      clientId: string,
      qrToken: string,
      options: { sendWelcome?: boolean; sendTest?: boolean } = {},
    ) => {
      const reg = await ensureServiceWorkerReady();
      if (!reg || !reg.pushManager) {
        throw new Error(
          "Les notifications push ne sont pas supportées sur ce navigateur.",
        );
      }

      const pubKey = await fetchVapidKey();
      const appServerKey = urlBase64ToUint8Array(pubKey);

      let sub = await reg.pushManager.getSubscription();
      if (sub && !keysMatch(sub.options.applicationServerKey, appServerKey)) {
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }

      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey,
        });
      }

      const sendToServer = async (subscription: PushSubscription) => {
        const subJson = subscription.toJSON();
        return fetch("/api/loyalty/push", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_id: clientId,
            qr_token: qrToken,
            endpoint: subscription.endpoint,
            keys: subJson.keys,
            send_welcome: Boolean(options.sendWelcome),
            send_test: Boolean(options.sendTest),
          }),
        });
      };

      let res = await sendToServer(sub);
      if (res.status === 410) {
        await sub.unsubscribe().catch(() => {});
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey,
        });
        res = await sendToServer(sub);
      }

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          json.error || "Impossible d'enregistrer cet appareil pour les notifications.",
        );
      }

      // Fallback local immédiat si le relais push distant n'a pas pu délivrer (ex: mode avion/local)
      if ((options.sendWelcome || options.sendTest) && !json.pushSent) {
        await reg
          .showNotification(
            options.sendTest
              ? "🔔 Test notification TaïTaï"
              : "✅ Notifications activées — TaïTaï",
            {
              body: options.sendTest
                ? "Vos notifications fonctionnent sur cet appareil !"
                : "Vous serez prévenu(e) à chaque nouveau tampon et récompense !",
              icon: "/icons/pwa-192x192.png",
              badge: "/icons/pwa-192x192.png",
              data: { url: `/fidelite/carte/${encodeURIComponent(qrToken)}` },
            },
          )
          .catch(() => {});
      }

      setIsPushSubscribed(true);
      return json;
    },
    [fetchVapidKey],
  );

  // Pré-chargement de la clé VAPID + synchronisation/réparation automatique si la permission est déjà accordée
  useEffect(() => {
    if (!data?.client?.id) return;
    let cancelled = false;

    const syncExisting = async () => {
      try {
        await fetchVapidKey();
      } catch {
        // Ignoré au pré-chargement
      }
      if (
        cancelled ||
        typeof window === "undefined" ||
        !("Notification" in window)
      ) {
        return;
      }
      setNotifPermission(Notification.permission);
      if (Notification.permission !== "granted") {
        setIsPushSubscribed(false);
        return;
      }

      try {
        await subscribeDeviceToPush(data.client.id, data.client.qr_token, {
          sendWelcome: false,
        });
      } catch {
        if (!cancelled) {
          setIsPushSubscribed(false);
        }
      }
    };

    void syncExisting();
    return () => {
      cancelled = true;
    };
  }, [data?.client?.id, data?.client?.qr_token, fetchVapidKey, subscribeDeviceToPush]);

  const handleInstallPwa = async () => {
    const outcome = await triggerInstall();
    if (outcome === "accepted") {
      setJustInstalled(true);
      setShowInstallHelp(false);
      return;
    }
    if (outcome === "manual") {
      setShowInstallHelp((prev) => !prev);
    }
  };

  const handleEnableNotifications = async () => {
    setNotifStatus("");

    if (typeof window === "undefined") return;

    // Cas spécifique iPhone / iPad : iOS exige d'installer d'abord la Web App sur l'écran d'accueil
    if (platform.isIos && !isInstalled && !("Notification" in window)) {
      setShowInstallHelp(true);
      setNotifStatus(
        "Sur iPhone / iPad, installez d'abord TaïTaï sur votre écran d'accueil (voir les étapes ci-dessus), puis ouvrez l'application depuis votre écran d'accueil pour activer les notifications.",
      );
      return;
    }

    if (
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setNotifPermission("unsupported");
      setNotifStatus(
        platform.isInAppBrowser
          ? "Ouvrez cette page dans Chrome ou Safari (menu ⋮ en haut → Ouvrir dans le navigateur) pour activer les notifications."
          : "Les notifications push ne sont pas supportées sur ce navigateur.",
      );
      return;
    }

    if (Notification.permission === "denied") {
      setNotifPermission("denied");
      setNotifStatus(
        "Les notifications sont bloquées dans votre navigateur. Touchez l'icône cadenas/réglages à gauche de l'adresse web → Autoriser les notifications, puis actualisez la page.",
      );
      return;
    }

    try {
      // Important (Safari/iOS/Firefox) : requestPermission() doit être le 1er await dans le geste clic
      let permission: NotificationPermission = Notification.permission;
      if (permission === "default") {
        permission = await Notification.requestPermission();
      }
      setNotifPermission(permission);

      if (permission !== "granted") {
        setNotifStatus(
          permission === "denied"
            ? "Notifications bloquées. Vous pouvez les autoriser depuis l'icône à gauche de la barre d'adresse."
            : "Autorisation annulée. Touchez à nouveau le bouton quand vous souhaitez les activer.",
        );
        return;
      }

      if (!data?.client?.id) return;

      setNotifBusy(true);
      await subscribeDeviceToPush(data.client.id, data.client.qr_token, {
        sendWelcome: true,
      });
      setNotifStatus(
        "Notifications activées ! Une notification de confirmation vient d'être envoyée.",
      );
    } catch (err) {
      setIsPushSubscribed(false);
      setNotifStatus(
        err instanceof Error
          ? err.message
          : "Impossible d'activer les notifications sur cet appareil.",
      );
    } finally {
      setNotifBusy(false);
    }
  };

  const handleTestNotification = async () => {
    if (!data?.client?.id || testingPush) return;
    setTestingPush(true);
    setNotifStatus("");
    try {
      await subscribeDeviceToPush(data.client.id, data.client.qr_token, {
        sendTest: true,
      });
      setNotifStatus("Notification de test envoyée sur votre appareil !");
    } catch (err) {
      setNotifStatus(
        err instanceof Error ? err.message : "Échec de l'envoi du test.",
      );
    } finally {
      setTestingPush(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="rounded-2xl border border-error-200 bg-error-50 p-6 text-sm text-error-600">
          {error || "Carte fidélité introuvable."}
        </p>
      </div>
    );
  }

  const { client, settings, stamps, birthdayToday, birthdayMessage } = data;
  const stampsRequired = settings.stamps_required || 10;
  const cardUrl = origin ? `${origin}/fidelite/carte/${client.qr_token}` : "";

  // Accueil selon l'heure de la journée
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";

  // Prochain palier de récompense
  const currentStamps = Math.min(client.stamps_count, stampsRequired);
  const rewards = resolveRewards(
    settings.rewards ?? [],
    client.reward_overrides ?? [],
    stampsRequired,
  );
  const nextReward = rewards.find((r) => r.stamp > currentStamps);
  const stampsToNext = nextReward ? nextReward.stamp - currentStamps : 0;

  return (
    <div className="min-h-[85vh] py-4">
      <div className="mx-auto max-w-xl space-y-5">
        {/* Bannière Anniversaire */}
        {birthdayToday && birthdayMessage && (
          <div className="rounded-3xl border border-pink-300 bg-gradient-to-r from-pink-500 to-orange-500 p-5 text-white shadow-lg">
            <div className="mb-1 flex items-center gap-2 text-sm font-bold">
              <Cake className="h-5 w-5" />
              Joyeux Anniversaire {client.first_name} !
            </div>
            <p className="text-sm leading-relaxed text-white/95">
              {birthdayMessage}
            </p>
          </div>
        )}

        {/* En-tête + actions */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-600">
              Ma carte de fidélité
            </p>
            <h1 className="truncate text-xl font-bold text-gray-900 dark:text-white">
              {greeting}, {client.first_name}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <CardHistory token={token} />
            <CardInfo token={token} client={client} onSave={loadCard} />
          </div>
        </div>

        {/* Carte physique 3D (recto : identité, verso : QR code) */}
        <LoyaltyCard3D
          firstName={client.first_name}
          lastName={client.last_name}
          qrValue={cardUrl || client.qr_token}
          qrToken={client.qr_token}
          active={client.status === "active"}
          memberSince={
            client.created_at
              ? String(new Date(client.created_at).getFullYear())
              : undefined
          }
        />

        {/* Tampons : bloc séparé de la carte */}
        <section className="rounded-3xl border border-orange-200 bg-white shadow-lg dark:border-gray-800 dark:bg-gray-900">
          <div className="px-2 py-6 sm:px-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-white">
                <Award className="h-4 w-4 text-brand-500" />
                Cycle{" "}
                {client.gifts_count +
                  (client.saved_gifts?.length ?? 0) +
                  1} · {Math.min(client.stamps_count, stampsRequired)} /{" "}
                {stampsRequired} tampons
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                <Gift className="h-3.5 w-3.5" />
                {client.gifts_count} cadeau(x)
              </span>
            </div>

            {/* Progression vers le prochain cadeau */}
            <div className="mb-4 px-1">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={stampsRequired}
                aria-valuenow={currentStamps}
                aria-label="Progression du cycle"
                className="relative h-2.5 rounded-full bg-orange-100 dark:bg-gray-800"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-[width] duration-700 ease-out"
                  style={{ width: `${(currentStamps / stampsRequired) * 100}%` }}
                />
                {rewards.map((r) => (
                  <span
                    key={r.stamp}
                    aria-hidden
                    className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm dark:border-gray-900 ${
                      r.stamp <= currentStamps ? "bg-orange-500" : "bg-amber-300"
                    }`}
                    style={{ left: `${(r.stamp / stampsRequired) * 100}%` }}
                  />
                ))}
              </div>
              {nextReward && (
                <p className="mt-2.5 text-xs text-gray-600 dark:text-gray-300">
                  Plus que{" "}
                  <strong className="text-orange-600">
                    {stampsToNext} tampon{stampsToNext > 1 ? "s" : ""}
                  </strong>{" "}
                  avant : <strong className="text-gray-900 dark:text-white">{nextReward.text}</strong>
                </p>
              )}
            </div>

            <StampGrid
              client={client}
              defaults={settings.rewards ?? []}
              limit={stampsRequired}
            />
            {client.saved_gifts?.map((gift) => (
              <div
                key={gift.cycle}
                className="mt-3 flex items-center gap-3 rounded-xl bg-orange-50 p-3 text-sm text-orange-950"
              >
                <Gift className="size-5 shrink-0 text-orange-600" />
                <div className="min-w-0">
                  <strong>Cadeau réservé · Cycle {gift.cycle}</strong>
                  <p className="break-words">{gift.text}</p>
                </div>
              </div>
            ))}
            {client.stamps_count >= stampsRequired && (
              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-center text-sm font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <strong>
                  Carte complète ! Votre cadeau vous attend chez TaïTaï.
                </strong>
                <p className="mt-1 font-normal">
                  Récupérez votre cadeau ou demandez à le garder pour plus tard
                  pour commencer le cycle{" "}
                  {client.gifts_count + (client.saved_gifts?.length ?? 0) + 2}.
                </p>
                {client.stamps_count > stampsRequired && (
                  <p className="mt-1">
                    Tampons conservés pour la suite :{" "}
                    {client.stamps_count - stampsRequired}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* PWA Install + Notifications */}
        <section className="rounded-3xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <div className="space-y-2.5">
              {isInstalled ? (
                justInstalled && (
                  <div className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <Smartphone className="h-4 w-4" />
                    Application installée sur votre appareil
                  </div>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleInstallPwa}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-gray-800 active:scale-[0.99] dark:bg-white dark:text-gray-900"
                  >
                    <Download className="h-4 w-4" />
                    {canNativePrompt
                      ? "Installer l'application sur mon appareil"
                      : "Installer l'application sur mon téléphone"}
                  </button>

                  {showInstallHelp && (
                    <div className="space-y-2 rounded-2xl border border-orange-200 bg-orange-50/70 p-3.5 text-left text-xs leading-relaxed text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
                      {platform.isInAppBrowser ? (
                        <>
                          <p className="flex items-center gap-1.5 font-bold text-gray-900 dark:text-white">
                            <ExternalLink className="h-4 w-4 text-orange-600" />
                            Ouvrez d&apos;abord dans votre navigateur :
                          </p>
                          <p>
                            Vous êtes dans un navigateur intégré (WhatsApp,
                            Instagram ou Facebook). Touchez le menu{" "}
                            <strong>⋮</strong> ou <strong>⋯</strong> en haut à
                            droite puis choisissez{" "}
                            <strong>
                              « Ouvrir dans Chrome » / « Ouvrir dans Safari »
                            </strong>{" "}
                            pour installer l&apos;application.
                          </p>
                        </>
                      ) : platform.isIos ? (
                        <>
                          <p className="font-bold text-gray-900 dark:text-white">
                            Installer TaïTaï sur iPhone / iPad (2 secondes) :
                          </p>
                          <ol className="space-y-1.5 pl-1">
                            <li className="flex items-start gap-2">
                              <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-orange-600 text-[11px] font-bold text-white">
                                1
                              </span>
                              <span>
                                Dans <strong>Safari</strong>, touchez le bouton{" "}
                                <strong>Partager</strong>{" "}
                                <Share className="inline h-3.5 w-3.5 text-orange-600" />{" "}
                                en bas de l&apos;écran.
                              </span>
                            </li>
                            <li className="flex items-start gap-2">
                              <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-orange-600 text-[11px] font-bold text-white">
                                2
                              </span>
                              <span>
                                Faites défiler et touchez{" "}
                                <strong>« Sur l&apos;écran d&apos;accueil »</strong>{" "}
                                <PlusSquare className="inline h-3.5 w-3.5 text-orange-600" />{" "}
                                puis <strong>Ajouter</strong>.
                              </span>
                            </li>
                          </ol>
                        </>
                      ) : (
                        <>
                          <p className="font-bold text-gray-900 dark:text-white">
                            Installer TaïTaï sur votre appareil :
                          </p>
                          <p className="flex items-start gap-1.5">
                            <MoreVertical className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                            <span>
                              Ouvrez le menu de votre navigateur (icône{" "}
                              <strong>⋮</strong> en haut à droite sur Chrome /
                              Edge) puis touchez{" "}
                              <strong>« Installer l&apos;application »</strong>{" "}
                              ou{" "}
                              <strong>
                                « Ajouter à l&apos;écran d&apos;accueil »
                              </strong>
                              .
                            </span>
                          </p>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}

              {notifPermission === "granted" && isPushSubscribed ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Notifications activées sur cet appareil
                  </span>
                  <button
                    type="button"
                    disabled={testingPush}
                    onClick={handleTestNotification}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 shadow-2xs transition hover:bg-emerald-100 disabled:opacity-60 dark:bg-emerald-950 dark:text-emerald-200"
                  >
                    {testingPush ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <BellRing className="h-3 w-3" />
                    )}
                    Tester
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={notifBusy}
                  onClick={handleEnableNotifications}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50/60 px-4 py-2.5 text-xs font-semibold text-orange-900 transition hover:bg-orange-100/80 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  {notifBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin text-orange-600" />
                  ) : (
                    <Bell className="h-4 w-4 text-orange-600" />
                  )}
                  {notifBusy
                    ? "Activation des notifications..."
                    : "Activer les notifications"}
                </button>
              )}

              {notifStatus && (
                <p className="text-center text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                  {notifStatus}
                </p>
              )}
            </div>
        </section>

        {/* Historique */}
        {stamps.length > 0 && (
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <h2 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">
              Activité récente
            </h2>
            <div className="space-y-2">
              {stamps.slice(0, 6).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-300"
                >
                  <span>
                    {s.type === "gift_redeemed"
                      ? "🎁 Cadeau remis"
                      : "✓ +1 Tampon"}
                  </span>
                  <span className="text-gray-400">
                    {new Intl.DateTimeFormat("fr-FR", {
                      dateStyle: "medium",
                    }).format(new Date(s.created_at))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
