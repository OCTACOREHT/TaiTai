"use client";

import { getAdminSession } from "@/lib/admin-auth";
import styles from "./Clients.module.css";
import PageBreadCrumb from "@/components/common/PageBreadCrumb";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { exportToExcel } from "@/lib/export-excel";
import { supabase } from "@/lib/supabase-client";
import {
  ArrowUpDown,
  Clock,
  Download,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCcw,
  Search,
  ShoppingBag,
  Trophy,
  UserRound,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ErrorModal } from "@/components/ui/ErrorModal";

type ClientAccount = {
  id: string;
  nom: string;
  telephone: string | null;
  email: string | null;
  adresse: string | null;
  ville: string | null;
  departement: string | null;
  created_at: string | null;
  last_login_at: string | null;
  order_count: number;
  total_spent: number;
};

const formatDateTime = (value?: string | null) => {
  if (!value) return "Jamais";

  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
};

export default function ClientsPage() {
  const [clients, setClients] = useState<ClientAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorModal, setErrorModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    details?: string;
  }>({
    isOpen: false,
    title: "Erreur",
    message: "",
  });

  // Filter & Search states
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDepartement, setSelectedDepartement] = useState("");
  const [selectedVille, setSelectedVille] = useState("");
  const [minOrders, setMinOrders] = useState<number | "">("");
  const [sortBy, setSortBy] = useState<
    "orders" | "spent" | "name" | "last_login"
  >("orders");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  const loadClients = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    const [{ data, error }, ordersResult] = await Promise.all([
      supabase
        .from("clients")
        .select(
          "id, nom, telephone, email, adresse, ville, departement, created_at, last_login_at",
        )
        .not("last_login_at", "is", null)
        .order("last_login_at", { ascending: false }),
      supabase
        .from("commandes")
        .select("client_user_id, total")
        .not("client_user_id", "is", null),
    ]);

    if (error) {
      setErrorModal({
        isOpen: true,
        title: "Erreur de chargement",
        message: "Erreur lors du chargement des clients : " + error.message,
        details: "Veuillez rafraîchir la page.",
      });
    } else {
      const stats = new Map<
        string,
        { order_count: number; total_spent: number }
      >();

      if (!ordersResult.error) {
        (ordersResult.data || []).forEach((order) => {
          const clientId = order.client_user_id as string;
          const current = stats.get(clientId) || {
            order_count: 0,
            total_spent: 0,
          };
          stats.set(clientId, {
            order_count: current.order_count + 1,
            total_spent: current.total_spent + Number(order.total || 0),
          });
        });
      }

      setClients(
        (data || [])
          .map((client) => ({
            ...client,
            order_count: stats.get(client.id)?.order_count || 0,
            total_spent: stats.get(client.id)?.total_spent || 0,
          }))
          .sort(
            (a, b) =>
              b.order_count - a.order_count || b.total_spent - a.total_spent,
          ),
      );
    }

    if (showLoading) setLoading(false);
  };

  useEffect(() => {
    loadClients();
  }, []);

  useAutoRefresh(() => loadClients(false));

  // Extract unique departments / zones
  const departements = useMemo(() => {
    const set = new Set<string>();
    clients.forEach((c) => {
      if (c.departement?.trim()) set.add(c.departement.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
  }, [clients]);

  // Extract unique cities / communes (filtered by department if selected)
  const villes = useMemo(() => {
    const set = new Set<string>();
    clients.forEach((c) => {
      if (
        selectedDepartement &&
        c.departement?.trim().toLowerCase() !==
          selectedDepartement.trim().toLowerCase()
      ) {
        return;
      }
      if (c.ville?.trim()) set.add(c.ville.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
  }, [clients, selectedDepartement]);

  // Compute filtered & sorted clients
  const filteredClients = useMemo(() => {
    let result = [...clients];

    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      result = result.filter(
        (c) =>
          c.nom?.toLowerCase().includes(q) ||
          c.telephone?.toLowerCase().includes(q) ||
          c.email?.toLowerCase().includes(q) ||
          c.adresse?.toLowerCase().includes(q) ||
          c.ville?.toLowerCase().includes(q) ||
          c.departement?.toLowerCase().includes(q),
      );
    }

    if (selectedDepartement) {
      result = result.filter(
        (c) =>
          c.departement?.trim().toLowerCase() ===
          selectedDepartement.trim().toLowerCase(),
      );
    }

    if (selectedVille) {
      result = result.filter(
        (c) =>
          c.ville?.trim().toLowerCase() === selectedVille.trim().toLowerCase(),
      );
    }

    if (minOrders !== "" && !isNaN(Number(minOrders))) {
      result = result.filter((c) => c.order_count >= Number(minOrders));
    }

    result.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "orders") {
        cmp = a.order_count - b.order_count;
      } else if (sortBy === "spent") {
        cmp = a.total_spent - b.total_spent;
      } else if (sortBy === "name") {
        cmp = (a.nom || "").localeCompare(b.nom || "", "fr");
      } else if (sortBy === "last_login") {
        const aTime = a.last_login_at ? new Date(a.last_login_at).getTime() : 0;
        const bTime = b.last_login_at ? new Date(b.last_login_at).getTime() : 0;
        cmp = aTime - bTime;
      }

      return sortOrder === "desc" ? -cmp : cmp;
    });

    return result;
  }, [
    clients,
    searchTerm,
    selectedDepartement,
    selectedVille,
    minOrders,
    sortBy,
    sortOrder,
  ]);

  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [importMessage, setImportMessage] = useState("");
  const [importError, setImportError] = useState("");
  const confirmImport = useRef<HTMLDialogElement>(null);
  const selected = filteredClients.filter((c) => selection.has(c.id));
  const allSelected =
    !!filteredClients.length && selected.length === filteredClients.length;
  function toggleSelection(id: string) {
    setImportMessage("");
    setSelection((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  async function importSelection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (importing || !selected.length) return;
    const password = new FormData(event.currentTarget).get("password");
    setImporting(true);
    setImportError("");
    try {
      const session = await getAdminSession();
      if (!session?.user.email)
        throw new Error("Reconnectez-vous au compte administrateur.");
      const response = await fetch("/api/loyalty/clients/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: selected.map((c) => c.id),
          email: session.user.email,
          password,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Import impossible.");
      setReasons(result.reasons ?? {});
      setSelection(new Set());
      const messages = [
        result.created &&
          (result.created === 1
            ? "1 carte créée"
            : `${result.created} cartes créées`),
        result.existing &&
          (result.existing === 1
            ? "1 carte déjà associée"
            : `${result.existing} cartes déjà associées`),
        selected.length > 1 &&
          result.skipped.length &&
          `${result.skipped.length} à vérifier`,
        result.missing && `${result.missing} compte(s) indisponible(s)`,
      ];
      setImportMessage(messages.filter(Boolean).join(" · "));
      confirmImport.current?.close();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import impossible.");
    } finally {
      setImporting(false);
    }
  }

  useEffect(() => {
    setSelection(new Set());
    setImportMessage("");
  }, [searchTerm, selectedDepartement, selectedVille, minOrders]);
  const [pageIndex, setPageIndex] = useState(0);
  const listRef = useRef<HTMLElement>(null);
  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(filteredClients.length / pageSize));
  const page = Math.min(pageIndex, pages - 1);
  const start = page * pageSize;
  const visible = filteredClients.slice(start, start + pageSize);
  useEffect(() => {
    setPageIndex(0);
  }, [
    searchTerm,
    selectedDepartement,
    selectedVille,
    minOrders,
    sortBy,
    sortOrder,
  ]);

  function changePage(next: number) {
    setPageIndex(next);
    listRef.current?.scrollIntoView({ block: "start" });
  }

  const pagination = pages > 1 && (
    <nav aria-label="Pages des clients" className={styles.pages}>
      <button
        type="button"
        aria-label="Page précédente"
        disabled={!page}
        onClick={() => changePage(page - 1)}
      >
        <ChevronLeft size={16} />
      </button>
      <select
        aria-label="Choisir une page"
        value={page}
        onChange={(e) => changePage(Number(e.target.value))}
      >
        {Array.from({ length: pages }, (_, i) => (
          <option key={i} value={i}>
            Page {i + 1} sur {pages}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label="Page suivante"
        disabled={page + 1 === pages}
        onClick={() => changePage(page + 1)}
      >
        <ChevronRight size={16} />
      </button>
    </nav>
  );

  const hasActiveFilters =
    Boolean(searchTerm) ||
    Boolean(selectedDepartement) ||
    Boolean(selectedVille) ||
    minOrders !== "";

  const resetFilters = () => {
    setSearchTerm("");
    setSelectedDepartement("");
    setSelectedVille("");
    setMinOrders("");
    setSortBy("orders");
    setSortOrder("desc");
  };

  const metrics = useMemo(() => {
    const today = new Date().toDateString();
    const connectedToday = clients.filter((client) =>
      client.last_login_at
        ? new Date(client.last_login_at).toDateString() === today
        : false,
    ).length;

    return {
      total: clients.length,
      connectedToday,
      totalOrders: clients.reduce((sum, client) => sum + client.order_count, 0),
    };
  }, [clients]);

  const exportClients = () => {
    if (filteredClients.length === 0) {
      setErrorModal({
        isOpen: true,
        title: "Export impossible",
        message: "Aucun client à exporter.",
        details: "La liste filtrée des clients est vide.",
      });
      return;
    }

    exportToExcel({
      filename: `clients-taitai-${new Date().toISOString().slice(0, 10)}.xls`,
      sheetName: "Clients",
      headers: [
        "Rang",
        "Nom",
        "Telephone",
        "Email",
        "Adresse",
        "Departement/Zone",
        "Commune/Ville",
        "Commandes",
        "Total depense HTG",
        "Derniere connexion",
        "Inscription",
        "ID client",
      ],
      rows: filteredClients.map((client, index) => [
        index + 1,
        client.nom,
        client.telephone || "",
        client.email || "",
        client.adresse || "",
        client.departement || "",
        client.ville || "",
        client.order_count,
        client.total_spent,
        formatDateTime(client.last_login_at),
        formatDateTime(client.created_at),
        client.id,
      ]),
    });
  };

  return (
    <div className="space-y-6">
      <ErrorModal
        isOpen={errorModal.isOpen}
        onClose={() => setErrorModal((prev) => ({ ...prev, isOpen: false }))}
        title={errorModal.title}
        message={errorModal.message}
        details={errorModal.details}
      />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageBreadCrumb pageTitle="Clients" />
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={exportClients}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-medium text-white shadow-theme-xs transition hover:bg-brand-600"
          >
            <Download className="h-4 w-4" />
            Exporter Excel ({filteredClients.length})
          </button>
          <button
            type="button"
            onClick={() => loadClients()}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 shadow-theme-xs transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
          >
            <RefreshCcw className="h-4 w-4" />
            Actualiser
          </button>
        </div>
      </div>

      <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-theme-xs dark:border-gray-800 dark:bg-white/[0.03]">
        <p className="text-sm text-brand-500">Utilisateurs du site client</p>
        <h1 className="mt-4 text-3xl font-semibold text-gray-900 dark:text-white/90">
          Gestion & Recherche des clients
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-gray-500 dark:text-gray-400">
          Recherchez par zone, commune, nom, téléphone ou filtrez par nombre de
          commandes pour analyser vos meilleurs clients.
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard
          label="Clients enregistrés"
          value={metrics.total}
          icon={<UserRound />}
        />
        <MetricCard
          label="Connexions aujourd'hui"
          value={metrics.connectedToday}
          icon={<Clock />}
        />
        <MetricCard
          label="Commandes clients"
          value={metrics.totalOrders}
          icon={<ShoppingBag />}
        />
      </div>

      {/* Barre de Recherche et Filtres par Zone */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-theme-xs dark:border-gray-800 dark:bg-white/[0.03] space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Rechercher par nom, téléphone, email, adresse, zone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-gray-50/50 pl-10 pr-10 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white dark:placeholder:text-gray-500"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
            >
              <X className="h-3.5 w-3.5 text-gray-500" />
              Réinitialiser les filtres
            </button>
          )}
        </div>

        {/* Grille des filtres avancés */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 pt-2 border-t border-gray-100 dark:border-gray-800">
          {/* Filtre Zone / Département */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">
              Zone / Département
            </label>
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <select
                value={selectedDepartement}
                onChange={(e) => {
                  setSelectedDepartement(e.target.value);
                  setSelectedVille(""); // reset city when department changes
                }}
                className="w-full rounded-xl border border-gray-200 bg-white pl-8 pr-3 py-2 text-xs text-gray-900 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
              >
                <option value="">
                  Toutes les zones ({departements.length})
                </option>
                {departements.map((dep) => (
                  <option key={dep} value={dep}>
                    {dep}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Filtre Commune / Ville */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">
              Commune / Ville
            </label>
            <select
              value={selectedVille}
              onChange={(e) => setSelectedVille(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            >
              <option value="">Toutes les communes ({villes.length})</option>
              {villes.map((ville) => (
                <option key={ville} value={ville}>
                  {ville}
                </option>
              ))}
            </select>
          </div>

          {/* Commandes min. */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">
              Commandes min.
            </label>
            <input
              type="number"
              min="0"
              placeholder="Ex: 1"
              value={minOrders}
              onChange={(e) =>
                setMinOrders(
                  e.target.value === "" ? "" : Number(e.target.value),
                )
              }
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            />
          </div>

          {/* Tri */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">
              Trier par
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
              >
                <option value="orders">Nombre de commandes</option>
                <option value="spent">Total dépensé</option>
                <option value="name">Nom client (A-Z)</option>
                <option value="last_login">Dernière connexion</option>
              </select>
              <button
                type="button"
                title={
                  sortOrder === "desc" ? "Ordre décroissant" : "Ordre croissant"
                }
                onClick={() =>
                  setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
                }
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <section
        ref={listRef}
        className={`${styles.directory} scroll-mt-24 rounded-2xl border border-gray-200 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-white/[0.03]`}
      >
        <div className={styles.toolbar}>
          <h3 className="flex items-center gap-2 font-semibold">
            Clients
            <span className="rounded-full bg-orange-50 px-2 py-0.5 text-xs text-orange-800">
              {filteredClients.length}
            </span>
          </h3>
          {!loading && filteredClients.length > 1 && (
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className={styles.check}
                checked={allSelected}
                ref={(node) => {
                  if (node)
                    node.indeterminate = !!selected.length && !allSelected;
                }}
                onChange={() => {
                  setImportMessage("");
                  setSelection(
                    allSelected
                      ? new Set()
                      : new Set(filteredClients.map((c) => c.id)),
                  );
                }}
              />
              {allSelected ? "Tout désélectionner" : "Tout sélectionner"}
            </label>
          )}
          {selected.length > 0 && (
            <button
              type="button"
              className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
              disabled={!selected.length || importing}
              onClick={() => {
                setImportError("");
                confirmImport.current?.showModal();
              }}
            >
              Ajouter à la fidélité
              {selected.length > 1 && ` (${selected.length})`}
            </button>
          )}
          {!loading && pagination}
        </div>
        {importMessage && (
          <p role="status" className="px-4 pb-3 text-sm font-medium">
            {importMessage}
          </p>
        )}
        <dialog
          ref={confirmImport}
          aria-labelledby="import-title"
          onCancel={(e) => {
            if (importing) e.preventDefault();
          }}
          onClose={(e) => e.currentTarget.querySelector("form")?.reset()}
          className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6 text-gray-900 shadow-xl backdrop:bg-gray-950/50 dark:bg-gray-900 dark:text-white"
        >
          <form onSubmit={importSelection} className="space-y-4">
            <h2 id="import-title" className="text-lg font-bold">
              Ajouter à la fidélité
            </h2>
            <p className="text-sm">
              {selected.length === 1
                ? `Créer une carte pour ${selected[0].nom} ?`
                : `Créer les cartes de ${selected.length} clients ?`}{" "}
              Les doublons seront ignorés.
            </p>
            <label className="block text-sm font-medium">
              Mot de passe administrateur
              <input
                required
                name="password"
                type="password"
                autoComplete="current-password"
                className="mt-2 block w-full rounded-lg border border-gray-300 bg-transparent p-2"
              />
            </label>
            {importError && (
              <p role="alert" className="text-sm text-red-500">
                {importError}
              </p>
            )}
            <div className="flex justify-end gap-4">
              <button
                disabled={importing}
                type="button"
                onClick={() => confirmImport.current?.close()}
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={importing || !selected.length}
                className="rounded-xl bg-brand-500 px-4 py-2 font-semibold text-white"
              >
                {importing ? "Ajout en cours…" : "Confirmer l’ajout"}
              </button>
            </div>
          </form>
        </dialog>
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <Loader2 className="h-10 w-10 animate-spin text-brand-500" />
          </div>
        ) : clients.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            Aucun client connecté pour le moment.
          </div>
        ) : filteredClients.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-500 space-y-3">
            <p className="font-semibold text-gray-700 dark:text-gray-300">
              Aucun client ne correspond à vos critères de recherche.
            </p>
            <p className="text-xs text-gray-400">
              Essayez de modifier votre recherche ou de réinitialiser vos
              filtres.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
            >
              <X className="h-3.5 w-3.5" />
              Réinitialiser les filtres
            </button>
          </div>
        ) : (
          <>
            <div className={`${styles.row} ${styles.head}`} aria-hidden="true">
              <span>Client</span>
              <span className={styles.zone}>Localisation</span>
              <span className={styles.number}>Commandes</span>
              <span className={styles.number}>Total dépensé</span>
              <span className={styles.login}>Dernière connexion</span>
            </div>
            {visible.map((client, index) => {
              const rank = start + index + 1;
              const location = [client.ville, client.departement]
                .filter(Boolean)
                .join(", ");
              const amount =
                client.total_spent.toLocaleString("fr-FR", {
                  maximumFractionDigits: 0,
                }) + " HTG";
              return (
                <div
                  key={client.id}
                  className={styles.item}
                  data-selected={selection.has(client.id)}
                >
                  <input
                    type="checkbox"
                    className={styles.check}
                    aria-label={`Sélectionner ${client.nom}`}
                    checked={selection.has(client.id)}
                    onChange={() => toggleSelection(client.id)}
                  />
                  <details className={styles.entry}>
                    <summary className={styles.row}>
                      <span className={styles.identity}>
                        <span className={styles.avatar}>
                          {client.nom?.trim().slice(0, 2) || "CL"}
                        </span>
                        <span className={styles.name}>
                          <strong>{client.nom || "Sans nom"}</strong>
                          <span>
                            {client.telephone ||
                              client.email ||
                              "Contact non renseigné"}
                          </span>
                          {reasons[client.id] && (
                            <small
                              role="status"
                              className="block text-xs text-orange-700 dark:text-orange-300"
                            >
                              {reasons[client.id]}
                            </small>
                          )}
                        </span>
                      </span>
                      <span className={styles.zone}>
                        <strong>
                          {client.ville || client.departement || "—"}
                        </strong>
                        {client.ville && <span>{client.departement}</span>}
                      </span>
                      <span className={styles.orders}>
                        {rank <= 3 &&
                          sortBy === "orders" &&
                          sortOrder === "desc" &&
                          client.order_count > 0 && (
                            <Trophy
                              aria-label={`Rang ${rank}`}
                              size={14}
                              color={
                                ["#ce8500", "#8995a6", "#ba693c"][rank - 1]
                              }
                            />
                          )}
                        {client.order_count}
                        <span className={styles.mobile}>
                          {client.order_count === 1 ? "commande" : "commandes"}
                        </span>
                      </span>
                      <strong className={styles.amount}>{amount}</strong>
                      <span className={styles.login}>
                        {formatDateTime(client.last_login_at)}
                      </span>
                      <ChevronDown
                        size={17}
                        className={styles.chevron}
                        aria-hidden
                      />
                    </summary>
                    <dl className={styles.info}>
                      <div>
                        <dt>Coordonnées</dt>
                        <dd>
                          {client.telephone && (
                            <a href={`tel:${client.telephone}`}>
                              <Phone size={14} />
                              {client.telephone}
                            </a>
                          )}
                          {client.email && (
                            <a href={`mailto:${client.email}`}>
                              <Mail size={14} />
                              {client.email}
                            </a>
                          )}
                          {!client.telephone &&
                            !client.email &&
                            "Non renseignées"}
                        </dd>
                      </div>
                      <div>
                        <dt>Adresse</dt>
                        <dd>
                          {location || "Zone non renseignée"}
                          <br />
                          {client.adresse || "Adresse non renseignée"}
                        </dd>
                      </div>
                      <div>
                        <dt>Activité</dt>
                        <dd>
                          Dernière connexion ·{" "}
                          {formatDateTime(client.last_login_at)}
                          <br />
                          Inscription ·{" "}
                          {client.created_at
                            ? formatDateTime(client.created_at)
                            : "Non renseignée"}
                        </dd>
                      </div>
                      <div>
                        <dt>Référence</dt>
                        <dd>
                          Position dans la liste · #{rank}
                          <br />
                          ID · {client.id.slice(0, 8)}
                        </dd>
                      </div>
                    </dl>
                  </details>
                </div>
              );
            })}
            {pages > 1 && <div className={styles.footer}>{pagination}</div>}
          </>
        )}
      </section>
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-theme-xs dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-500">
          {icon}
        </div>
      </div>
      <p className="mt-4 text-2xl font-semibold text-gray-900 dark:text-white/90">
        {value}
      </p>
    </div>
  );
}
