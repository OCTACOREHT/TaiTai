"use client";

import { ClientRewards } from "@/components/loyalty/Rewards";
import PageBreadCrumb from "@/components/common/PageBreadCrumb";
import LoyaltyTabs from "@/components/loyalty/LoyaltyTabs";
import QrCodeCanvas from "@/components/loyalty/QrCodeCanvas";
import { getAdminSession } from "@/lib/admin-auth";
import type {
  LoyaltyClient,
  LoyaltySettings,
  LoyaltyStamp,
} from "@/types/loyalty";
import {
  Bell,
  Cake,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Gift,
  Loader2,
  Mail,
  MessageCircle,
  Minus,
  Plus,
  Search,
  Send,
  Stamp,
  Pencil,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

function isClientBirthdayToday(birthDateStr?: string | null): boolean {
  if (!birthDateStr) return false;
  const parts = birthDateStr.slice(0, 10).split("-");
  if (parts.length !== 3) return false;
  const now = new Date();
  return (
    now.getMonth() + 1 === Number(parts[1]) &&
    now.getDate() === Number(parts[2])
  );
}

function formatBirthDate(birthDateStr?: string | null): string {
  if (!birthDateStr) return "—";
  const parts = birthDateStr.slice(0, 10).split("-");
  if (parts.length !== 3) return birthDateStr;
  const date = new Date(
    Number(parts[0]),
    Number(parts[1]) - 1,
    Number(parts[2]),
  );
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(date);
}

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatBirthdayText(template: string, client: LoyaltyClient): string {
  return template
    .replace(/\{prenom\}/gi, client.first_name)
    .replace(/\{nom\}/gi, client.last_name);
}

export default function LoyaltyClientsPage() {
  const [clients, setClients] = useState<LoyaltyClient[]>([]);
  const [settings, setSettings] = useState<LoyaltySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "all" | "active" | "pending" | "birthday"
  >("all");
  const [staffName, setStaffName] = useState("Admin");
  const [origin, setOrigin] = useState("");

  // Add client modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addFirstName, setAddFirstName] = useState("");
  const [addLastName, setAddLastName] = useState("");
  const [addBirthDate, setAddBirthDate] = useState("");
  const [addPhone, setAddPhone] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState("");

  // Profile modal
  const [selectedClient, setSelectedClient] = useState<LoyaltyClient | null>(
    null,
  );
  const [profileStamps, setProfileStamps] = useState<LoyaltyStamp[]>([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [stampError, setStampError] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const profileRequest = useRef(0);
  const openedFromUrl = useRef(false);
  const [giftNotice, setGiftNotice] = useState("");
  const [stampBusyId, setStampBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [birthdayDraft, setBirthdayDraft] = useState("");
  const [sendingBirthday, setSendingBirthday] = useState(false);
  const [birthdayFeedback, setBirthdayFeedback] = useState<string | null>(null);
  const [copiedCardLink, setCopiedCardLink] = useState(false);

  const loadClients = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/loyalty/clients", { cache: "no-store" });
      if (!res.ok) throw new Error("Erreur chargement clients");
      const json = await res.json();
      setClients(json.clients || []);
      setSettings(json.settings || null);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
      const params = new URLSearchParams(window.location.search);
      const statusParam = params.get("status");
      const bdayParam = params.get("birthday");
      if (statusParam === "pending") setFilter("pending");
      if (bdayParam === "today") setFilter("birthday");
    }

    getAdminSession().then((session) => {
      if (session?.user?.name) setStaffName(session.user.name);
    });

    loadClients();
  }, [loadClients]);

  const openProfile = useCallback(
    async (client: LoyaltyClient) => {
      const request = ++profileRequest.current;
      setStampError(null);
      setGiftNotice("");
      setProfileStamps([]);
      setSelectedClient(client);
      setBirthdayFeedback(null);
      setConfirmDeleteId(null);
      setBirthdayDraft(
        settings?.birthday_message
          ? formatBirthdayText(settings.birthday_message, client)
          : `Joyeux anniversaire ${client.first_name} ! 🎉`,
      );
      setProfileLoading(true);
      try {
        const res = await fetch(`/api/loyalty/clients/${client.id}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const json = await res.json();
          if (request !== profileRequest.current) return;
          setSelectedClient((prev) =>
            prev?.id === client.id ? json.client : prev,
          );
          setProfileStamps(json.stamps || []);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (request === profileRequest.current) setProfileLoading(false);
      }
    },
    [settings],
  );

  // Open profile automatically if ?open=id is in URL
  useEffect(() => {
    if (typeof window === "undefined" || clients.length === 0) return;
    const openId = new URLSearchParams(window.location.search).get("open");
    if (openId) {
      const target = clients.find((c) => c.id === openId);
      if (target && !openedFromUrl.current) {
        openedFromUrl.current = true;
        void openProfile(target);
      }
    }
  }, [clients, openProfile]);

  const stampsRequired = settings?.stamps_required || 10;
  const currentYear = new Date().getFullYear();

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (filter === "active" && c.status !== "active") return false;
      if (filter === "pending" && c.status !== "pending") return false;
      if (filter === "birthday" && !isClientBirthdayToday(c.birth_date))
        return false;

      if (!q) return true;
      const fullName = `${c.first_name} ${c.last_name}`.toLowerCase();
      return (
        fullName.includes(q) ||
        (c.phone || "").toLowerCase().includes(q) ||
        (c.email || "").toLowerCase().includes(q) ||
        c.qr_token.toLowerCase().includes(q)
      );
    });
  }, [clients, search, filter]);

  const pendingCount = useMemo(
    () => clients.filter((c) => c.status === "pending").length,
    [clients],
  );

  const birthdayCount = useMemo(
    () => clients.filter((c) => isClientBirthdayToday(c.birth_date)).length,
    [clients],
  );

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError("");
    setAddSubmitting(true);
    try {
      const res = await fetch("/api/loyalty/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: addFirstName,
          last_name: addLastName,
          birth_date: addBirthDate,
          phone: addPhone || null,
          email: addEmail || null,
          source: "admin",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur lors de la création.");

      setClients((prev) => [json.client, ...prev]);
      setShowAddModal(false);
      setAddFirstName("");
      setAddLastName("");
      setAddBirthDate("");
      setAddPhone("");
      setAddEmail("");
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleStampAction = async (
    clientId: string,
    action:
      | "add_stamp"
      | "remove_stamp"
      | "redeem_gift"
      | "save_gift"
      | "give_saved",
    giftCycle?: number,
  ) => {
    const cancelGift =
      action === "remove_stamp" &&
      selectedClient?.id === clientId &&
      selectedClient.stamps_count === stampsRequired;
    if (
      cancelGift &&
      !window.confirm(
        "Retirer ce tampon annulera le cadeau en attente. Confirmer la correction ?",
      )
    )
      return;
    setStampError(null);
    setGiftNotice("");
    const request = profileRequest.current;
    setStampBusyId(clientId);
    try {
      const res = await fetch(`/api/loyalty/clients/${clientId}/stamps`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          added_by: staffName,
          confirm_cancel: cancelGift,
          gift_cycle: giftCycle,
          cycle:
            selectedClient?.id === clientId
              ? selectedClient.gifts_count +
                (selectedClient.saved_gifts?.length ?? 0) +
                1
              : undefined,
        }),
      });
      const json = await res.json();
      if (json.settings) setSettings(json.settings);
      if (json.client) {
        setClients((prev) =>
          prev.map((c) => (c.id === clientId ? json.client : c)),
        );
        setSelectedClient((prev) =>
          prev?.id === clientId ? json.client : prev,
        );
      }
      if (!res.ok && !json.uncertain) {
        setStampError({ id: clientId, message: json.error || "Erreur tampon" });
        return;
      }
      if (json.uncertain) throw new Error(json.error);
      if (
        request === profileRequest.current &&
        selectedClient?.id === clientId
      ) {
        setProfileStamps(json.stamps || []);
        if (action === "give_saved")
          setGiftNotice(
            `Cadeau du cycle ${giftCycle} remis. Solde inchangé : ${json.client.stamps_count} tampon(s).`,
          );
        if (action === "redeem_gift" || action === "save_gift") {
          const cycle =
            json.client.gifts_count +
            (json.client.saved_gifts?.length ?? 0) +
            1;
          setGiftNotice(
            `${action === "save_gift" ? "Cadeau réservé" : "Cadeau remis"}. Cycle ${cycle} · ${json.client.stamps_count}/${json.settings.stamps_required} tampons.`,
          );
        }
      }
    } catch {
      // The server may already have committed. Refresh the balance without repeating the action.
      try {
        const res = await fetch(`/api/loyalty/clients/${clientId}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error();
        const current = await res.json();
        setClients((prev) =>
          prev.map((c) => (c.id === clientId ? current.client : c)),
        );
        setSelectedClient((prev) =>
          prev?.id === clientId ? current.client : prev,
        );
        if (request === profileRequest.current)
          setProfileStamps(current.stamps ?? []);
        setStampError({
          id: clientId,
          message:
            "Connexion interrompue. Solde actualisé, vérifiez l’historique avant de réessayer.",
        });
      } catch {
        setStampError({
          id: clientId,
          message:
            "Confirmation impossible. Rouvrez le profil pour vérifier le solde avant de réessayer.",
        });
      }
    } finally {
      setStampBusyId(null);
    }
  };

  const handleApproveClient = async (clientId: string) => {
    try {
      const res = await fetch(`/api/loyalty/clients/${clientId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "active" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setClients((prev) =>
        prev.map((c) => (c.id === clientId ? json.client : c)),
      );
      if (selectedClient?.id === clientId) {
        setSelectedClient(json.client);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteClient = async (clientId: string) => {
    try {
      const res = await fetch(`/api/loyalty/clients/${clientId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Erreur suppression");
      setClients((prev) => prev.filter((c) => c.id !== clientId));
      if (selectedClient?.id === clientId) setSelectedClient(null);
      setConfirmDeleteId(null);
    } catch (err) {
      console.error(err);
    }
  };

  const digits =
    selectedClient?.phone?.replace(/\D/g, "").replace(/^00/, "") ?? "";
  const whatsappPhone = digits.length === 8 ? "509" + digits : digits;
  const whatsappUrl =
    selectedClient && whatsappPhone
      ? `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
          formatBirthdayText(
            birthdayDraft.trim() ||
              settings?.birthday_message ||
              "Joyeux anniversaire {prenom} !",
            selectedClient,
          ),
        )}`
      : null;

  const handleSendBirthday = async (channel: "email" | "push") => {
    if (!selectedClient) return;
    setSendingBirthday(true);
    setBirthdayFeedback(null);
    try {
      const res = await fetch(
        `/api/loyalty/clients/${selectedClient.id}/birthday`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channel,
            custom_message: birthdayDraft,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur d'envoi.");

      setClients((prev) =>
        prev.map((c) => (c.id === selectedClient.id ? json.client : c)),
      );
      setSelectedClient(json.client);

      setBirthdayFeedback(
        channel === "push"
          ? `Notification push d’anniversaire envoyée à ${selectedClient.first_name} !`
          : `E-mail d’anniversaire envoyé à ${selectedClient.email} !`,
      );
    } catch (err) {
      setBirthdayFeedback(
        err instanceof Error ? err.message : "Erreur d'envoi.",
      );
    } finally {
      setSendingBirthday(false);
    }
  };

  const selectedCardUrl = selectedClient
    ? `${origin}/fidelite/carte/${selectedClient.qr_token}`
    : "";

  return (
    <div>
      <PageBreadCrumb pageTitle="Carte Fidélité — Clients" />
      <LoyaltyTabs />

      {/* Barre outils : Recherche + Filtres + Ajouter */}
      <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un client (nom, prénom, téléphone, email ou code QR)..."
            className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 pl-10 pr-4 text-sm text-gray-900 outline-hidden transition focus:border-brand-400 focus:bg-white dark:border-gray-700 dark:bg-gray-950 dark:text-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
              filter === "all"
                ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
            }`}
          >
            Tous ({clients.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("active")}
            className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
              filter === "active"
                ? "bg-emerald-600 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
            }`}
          >
            Actifs
          </button>
          <button
            type="button"
            onClick={() => setFilter("pending")}
            className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
              filter === "pending"
                ? "bg-amber-500 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
            }`}
          >
            En attente ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("birthday")}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium transition ${
              filter === "birthday"
                ? "bg-pink-600 text-white"
                : "bg-pink-50 text-pink-700 hover:bg-pink-100 dark:bg-pink-500/15 dark:text-pink-300"
            }`}
          >
            <Cake className="h-3.5 w-3.5" />
            Anniversaires ({birthdayCount})
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-medium text-white shadow-theme-xs transition hover:bg-brand-600"
          >
            <UserPlus className="h-4 w-4" />
            Ajouter un client
          </button>
        </div>
      </div>

      {/* Grille de Cards Clients */}
      {loading ? (
        <div className="flex h-56 items-center justify-center rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
          <Loader2 className="h-7 w-7 animate-spin text-brand-500" />
        </div>
      ) : filteredClients.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center dark:border-gray-700 dark:bg-gray-900">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Aucun client trouvé avec ces critères.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredClients.map((client) => {
            const bdayToday = isClientBirthdayToday(client.birth_date);
            const sentThisYear = client.last_birthday_sent_year === currentYear;
            const progress = Math.min(
              100,
              Math.round((client.stamps_count / stampsRequired) * 100),
            );
            const giftReady = client.stamps_count >= stampsRequired;
            const busy = stampBusyId === client.id;

            return (
              <div
                key={client.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 transition hover:shadow-md dark:bg-gray-900 ${
                  bdayToday
                    ? "border-pink-300 ring-2 ring-pink-500/15 dark:border-pink-500/40"
                    : "border-gray-200 dark:border-gray-800"
                }`}
              >
                <div>
                  {/* Header Card */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                        {client.first_name.charAt(0).toUpperCase()}
                        {client.last_name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="font-semibold text-gray-900 dark:text-white">
                          {client.first_name} {client.last_name}
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {client.birth_date
                            ? "Né(e) le " + formatBirthDate(client.birth_date)
                            : "Date de naissance à compléter"}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        client.status === "active"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
                      }`}
                    >
                      {client.status === "active" ? "Actif" : "En attente"}
                    </span>
                  </div>

                  {/* Badges Anniversaire / Cadeau prêt */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {bdayToday && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-pink-100 px-2.5 py-1 text-xs font-semibold text-pink-700 dark:bg-pink-500/20 dark:text-pink-300">
                        <Cake className="h-3.5 w-3.5" />
                        Anniversaire aujourd&apos;hui !
                      </span>
                    )}
                    {bdayToday && sentThisYear && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                        <Check className="h-3 w-3" />
                        Vœu envoyé
                      </span>
                    )}
                    {!!client.saved_gifts?.length && (
                      <span className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-900">
                        À remettre : {client.saved_gifts.length}
                      </span>
                    )}
                    {giftReady && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                        <Gift className="h-3.5 w-3.5" />
                        Cadeau disponible !
                      </span>
                    )}
                  </div>

                  {/* Contact */}
                  <div className="mt-3 space-y-1 text-xs text-gray-500 dark:text-gray-400">
                    {client.phone && <p>Tél : {client.phone}</p>}
                    {client.email && (
                      <p className="truncate">Email : {client.email}</p>
                    )}
                    <p className="font-mono text-[11px] text-gray-400">
                      Code : {client.qr_token}
                    </p>
                  </div>

                  {/* Progression tampons */}
                  <div className="mt-4 rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-gray-700 dark:text-gray-200">
                        {Math.min(client.stamps_count, stampsRequired)} /{" "}
                        {stampsRequired} tampons
                      </span>
                      <span className="text-gray-500 dark:text-gray-400">
                        🎁 {client.gifts_count} cadeau(x)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                      <div
                        className="h-full rounded-full bg-brand-500 transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                </div>

                {stampError?.id === client.id && (
                  <p role="alert" className="mt-2 text-xs text-red-600">
                    {stampError.message}
                  </p>
                )}
                {/* Actions rapides */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                  {client.status === "pending" ? (
                    <button
                      type="button"
                      onClick={() => handleApproveClient(client.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approuver
                    </button>
                  ) : giftReady ? (
                    <button
                      type="button"
                      onClick={() => openProfile(client)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-800 hover:bg-orange-100"
                    >
                      <Gift className="size-4" /> Cadeau à remettre
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStampAction(client.id, "add_stamp")}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-3 py-2 text-xs font-medium text-white transition hover:bg-brand-600 disabled:opacity-60"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Stamp className="h-3.5 w-3.5" />
                      )}
                      +1 Tampon
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openProfile(client)}
                    className="rounded-xl border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
                  >
                    Profil
                  </button>

                  {confirmDeleteId === client.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteClient(client.id)}
                        className="rounded-xl bg-error-600 px-2.5 py-2 text-xs font-medium text-white hover:bg-error-700"
                      >
                        Confirmer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-xl border border-gray-200 px-2 py-2 text-xs text-gray-500 dark:border-gray-700"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(client.id)}
                      aria-label="Supprimer le client"
                      className="rounded-xl border border-error-200 p-2 text-error-600 transition hover:bg-error-50 dark:border-error-500/30 dark:text-error-400 dark:hover:bg-error-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Ajouter un client */}
      {showAddModal && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Nouveau client fidélité
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateClient} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Prénom *
                  </label>
                  <input
                    required
                    value={addFirstName}
                    onChange={(e) => setAddFirstName(e.target.value)}
                    placeholder="Marie"
                    className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Nom *
                  </label>
                  <input
                    required
                    value={addLastName}
                    onChange={(e) => setAddLastName(e.target.value)}
                    placeholder="Jean"
                    className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Date de naissance *
                </label>
                <input
                  required
                  type="date"
                  value={addBirthDate}
                  onChange={(e) => setAddBirthDate(e.target.value)}
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Téléphone / WhatsApp (optionnel)
                </label>
                <input
                  value={addPhone}
                  onChange={(e) => setAddPhone(e.target.value)}
                  placeholder="+509 ..."
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  E-mail (optionnel)
                </label>
                <input
                  type="email"
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  placeholder="client@exemple.com"
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                />
              </div>

              {addError && (
                <div className="rounded-xl bg-error-50 p-3 text-xs text-error-600 dark:bg-error-500/10 dark:text-error-400">
                  {addError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 dark:border-gray-700 dark:text-gray-300"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={addSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60"
                >
                  {addSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Profil Client détaillé (format Card) */}
      {selectedClient && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl dark:border-gray-800 dark:bg-gray-900">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-4 dark:border-gray-800">
              <div className="flex min-w-0 items-center gap-3 [overflow-wrap:anywhere]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-500 text-base font-bold text-white">
                  {selectedClient.first_name.charAt(0).toUpperCase()}
                  {selectedClient.last_name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                      {selectedClient.first_name} {selectedClient.last_name}
                    </h2>
                    {isClientBirthdayToday(selectedClient.birth_date) && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-pink-100 px-3 py-0.5 text-xs font-semibold text-pink-700 dark:bg-pink-500/20 dark:text-pink-300">
                        <Cake className="h-3.5 w-3.5" />
                        Anniversaire aujourd&apos;hui !
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {selectedClient.birth_date
                      ? "Né(e) le " + formatBirthDate(selectedClient.birth_date)
                      : "Date de naissance à compléter"}{" "}
                    • {selectedClient.phone || "Pas de tél"} •{" "}
                    {selectedClient.email || "Pas d'email"}
                  </p>
                  <EditClientInfo
                    key={selectedClient.id}
                    client={selectedClient}
                    onSave={(updated) => {
                      setClients((prev) =>
                        prev.map((c) => (c.id === updated.id ? updated : c)),
                      );
                      setSelectedClient((prev) =>
                        prev?.id === updated.id ? updated : prev,
                      );
                      setBirthdayFeedback("");
                    }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
              {/* Colonne gauche: Tampons + Anniversaire + Historique */}
              <div className="space-y-5 md:col-span-2">
                {/* Carte Tampons */}
                <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-950">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-900 dark:text-white">
                      Cycle{" "}
                      {selectedClient.gifts_count +
                        (selectedClient.saved_gifts?.length ?? 0) +
                        1}{" "}
                      · {Math.min(selectedClient.stamps_count, stampsRequired)}{" "}
                      / {stampsRequired} tampons
                    </span>
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      🎁 {selectedClient.gifts_count} cadeau(x) reçu(s)
                    </span>
                  </div>

                  <ClientRewards
                    key={selectedClient.id}
                    client={selectedClient}
                    defaults={settings?.rewards ?? []}
                    limit={stampsRequired}
                    onSave={(updated) => {
                      setClients((prev) =>
                        prev.map((c) => (c.id === updated.id ? updated : c)),
                      );
                      setSelectedClient((prev) =>
                        prev?.id === updated.id ? updated : prev,
                      );
                    }}
                  />

                  {stampBusyId === selectedClient.id ? (
                    <p role="status" className="mb-3 text-sm text-gray-500">
                      Enregistrement en cours…
                    </p>
                  ) : (
                    giftNotice && (
                      <p
                        role="status"
                        className="mb-3 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800"
                      >
                        {giftNotice}
                      </p>
                    )
                  )}
                  {stampError?.id === selectedClient.id && (
                    <p role="alert" className="mb-3 text-sm text-red-600">
                      {stampError.message}
                    </p>
                  )}
                  {selectedClient.saved_gifts?.map((gift) => (
                    <div
                      key={gift.cycle}
                      className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-950"
                    >
                      <div className="min-w-0 flex-1 basis-36">
                        <strong>Cadeau réservé · Cycle {gift.cycle}</strong>
                        <p className="break-words">{gift.text}</p>
                      </div>
                      <button
                        type="button"
                        disabled={
                          profileLoading || stampBusyId === selectedClient.id
                        }
                        onClick={() =>
                          handleStampAction(
                            selectedClient.id,
                            "give_saved",
                            gift.cycle,
                          )
                        }
                        className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        Donner ce cadeau
                      </button>
                    </div>
                  ))}
                  {selectedClient.stamps_count >= stampsRequired && (
                    <div
                      role="status"
                      className="mb-3 rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-950"
                    >
                      <strong>Carte complète · Cadeau à choisir</strong>
                      <p className="mt-1">
                        Donnez le cadeau maintenant ou gardez-le pour plus tard.
                        Dans les deux cas, le cycle{" "}
                        {selectedClient.gifts_count +
                          (selectedClient.saved_gifts?.length ?? 0) +
                          2}{" "}
                        commence immédiatement.
                      </p>
                      {selectedClient.stamps_count > stampsRequired && (
                        <p className="mt-1 font-semibold">
                          Tampons conservés pour la suite :{" "}
                          {selectedClient.stamps_count - stampsRequired}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {selectedClient.stamps_count < stampsRequired && (
                      <button
                        type="button"
                        disabled={
                          profileLoading || stampBusyId === selectedClient.id
                        }
                        onClick={() =>
                          handleStampAction(selectedClient.id, "add_stamp")
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
                      >
                        <Plus className="h-4 w-4" />
                        Mettre +1 Tampon
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={
                        profileLoading ||
                        stampBusyId === selectedClient.id ||
                        selectedClient.stamps_count <= 0
                      }
                      onClick={() =>
                        handleStampAction(selectedClient.id, "remove_stamp")
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
                    >
                      <Minus className="h-3.5 w-3.5" />
                      Retirer 1
                    </button>
                    {selectedClient.stamps_count >= stampsRequired && (
                      <button
                        type="button"
                        disabled={
                          profileLoading || stampBusyId === selectedClient.id
                        }
                        onClick={() =>
                          handleStampAction(selectedClient.id, "redeem_gift")
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Gift className="h-4 w-4" />
                        Donner le cadeau
                      </button>
                    )}
                    {selectedClient.stamps_count >= stampsRequired && (
                      <button
                        type="button"
                        disabled={
                          profileLoading || stampBusyId === selectedClient.id
                        }
                        onClick={() =>
                          handleStampAction(selectedClient.id, "save_gift")
                        }
                        className="rounded-xl bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
                      >
                        Garder pour plus tard
                      </button>
                    )}
                  </div>
                </div>

                {/* Envoi direct message d'anniversaire */}
                <div
                  className={`rounded-2xl border p-4 ${
                    isClientBirthdayToday(selectedClient.birth_date)
                      ? "border-pink-300 bg-pink-50/70 dark:border-pink-500/30 dark:bg-pink-500/10"
                      : "border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950"
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Cake className="h-4 w-4 text-pink-600 dark:text-pink-400" />
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                        Message d&apos;anniversaire
                      </h3>
                    </div>
                    {selectedClient.last_birthday_sent_year === currentYear && (
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        ✓ Envoyé en {currentYear}
                      </span>
                    )}
                  </div>

                  <textarea
                    rows={3}
                    value={birthdayDraft}
                    onChange={(e) => setBirthdayDraft(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 bg-white p-3 text-xs text-gray-900 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  />

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={sendingBirthday || !selectedClient.email}
                      onClick={() => handleSendBirthday("email")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-pink-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-pink-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {sendingBirthday ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Mail className="h-3.5 w-3.5" />
                      )}
                      Envoyer par e-mail
                    </button>

                    <button
                      type="button"
                      disabled={sendingBirthday}
                      onClick={() => handleSendBirthday("push")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {sendingBirthday ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Bell className="h-3.5 w-3.5" />
                      )}
                      Notification push
                    </button>

                    {whatsappUrl && (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          setBirthdayFeedback(
                            "Vérifiez le compte et confirmez l’envoi dans WhatsApp.",
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Ouvrir WhatsApp
                      </a>
                    )}

                    {!selectedClient.email && !selectedClient.phone && (
                      <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                        <Send className="h-3.5 w-3.5" />
                        Ajoutez un email ou téléphone pour envoyer le message.
                      </span>
                    )}
                  </div>

                  {birthdayFeedback && (
                    <p className="mt-2 text-xs font-medium text-gray-700 dark:text-gray-200">
                      {birthdayFeedback}
                    </p>
                  )}
                </div>

                {/* Historique des tampons */}
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">
                    Historique des tampons
                  </h3>
                  {profileLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
                  ) : profileStamps.length === 0 ? (
                    <p className="text-xs text-gray-400">
                      Aucun passage enregistré.
                    </p>
                  ) : (
                    <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                      {profileStamps.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between rounded-xl border border-gray-100 px-3 py-2 text-xs dark:border-gray-800"
                        >
                          <span className="font-medium text-gray-800 dark:text-gray-200">
                            {s.type === "gift_redeemed"
                              ? "🎁 Cadeau remis"
                              : "✓ +1 Tampon"}
                            {s.added_by ? ` (${s.added_by})` : ""}
                          </span>
                          <span className="text-gray-400">
                            {formatDateTime(s.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Colonne droite: QR Code Carte Digitale + Suppression */}
              <div className="flex flex-col items-center justify-between rounded-2xl border border-gray-200 bg-gray-50 p-4 text-center dark:border-gray-800 dark:bg-gray-950">
                <div className="w-full">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Carte Digitale Client
                  </p>
                  <QrCodeCanvas
                    value={selectedCardUrl}
                    size={160}
                    label={selectedClient.qr_token}
                  />
                </div>

                <div className="mt-4 w-full space-y-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(selectedCardUrl);
                      setCopiedCardLink(true);
                      setTimeout(() => setCopiedCardLink(false), 2000);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedCardLink ? "Lien copié !" : "Copier lien carte"}
                  </button>
                  <a
                    href={`/fidelite/carte/${selectedClient.qr_token}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gray-900 px-3 py-2 text-xs font-medium text-white hover:bg-gray-800 dark:bg-white dark:text-gray-900"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Voir sa carte
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDeleteClient(selectedClient.id)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-error-200 px-3 py-2 text-xs font-medium text-error-600 hover:bg-error-50 dark:border-error-500/30 dark:text-error-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Supprimer ce client
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EditClientInfo({
  client,
  onSave,
}: {
  client: LoyaltyClient;
  onSave: (client: LoyaltyClient) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = Object.fromEntries(
      Array.from(data.entries(), ([key, value]) => [key, String(value).trim()]),
    );
    if (!fields.first_name || (client.last_name && !fields.last_name)) {
      setError("Le prénom et le nom sont obligatoires.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/loyalty/clients/" + client.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Modification impossible.");
      onSave(result.client);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Modification impossible.");
    } finally {
      setBusy(false);
    }
  }
  if (!editing)
    return (
      <button
        type="button"
        className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline dark:text-brand-400"
        onClick={() => {
          setError("");
          setEditing(true);
        }}
      >
        <Pencil size={14} />
        Modifier
      </button>
    );
  return (
    <form
      onSubmit={save}
      className="mt-3 text-sm text-gray-800 dark:text-gray-100"
    >
      <fieldset
        disabled={busy}
        className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {(
          [
            ["first_name", "Prénom", "text", true],
            ["last_name", "Nom", "text", Boolean(client.last_name)],
            [
              "birth_date",
              "Date de naissance",
              "date",
              Boolean(client.birth_date),
            ],
            ["phone", "Téléphone / WhatsApp", "tel", false],
            ["email", "Email", "email", false],
          ] as const
        ).map(([name, label, type, required]) => (
          <label
            key={name}
            className={name === "email" ? "sm:col-span-2" : "min-w-0"}
          >
            {label}
            {required ? " *" : ""}
            <input
              type={type}
              name={name}
              required={required}
              defaultValue={
                name === "birth_date"
                  ? (client.birth_date?.slice(0, 10) ?? "")
                  : (client[name] ?? "")
              }
              className="mt-1 block w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 focus:border-brand-500 dark:border-gray-700 dark:bg-gray-950"
            />
          </label>
        ))}
        {error && (
          <p role="alert" className="text-red-500 sm:col-span-2">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button
            type="submit"
            className="rounded-lg bg-brand-500 px-3 py-2 font-semibold text-white"
          >
            {busy ? "Enregistrement…" : "Enregistrer"}
          </button>
          <button type="button" onClick={() => setEditing(false)}>
            Annuler
          </button>
        </div>
      </fieldset>
    </form>
  );
}
