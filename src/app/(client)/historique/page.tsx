"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase-client";
import { useAuth } from "@/context/AuthContext";
import { MOCK_ORDERS } from "@/lib/mock-orders";
import {
  Bike,
  CalendarDays,
  ChevronRight,
  Clock,
  MapPin,
  Package,
  ReceiptText,
  ShoppingBag,
  Store,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";

type OrderItem = {
  id: string;
  nom_plat: string;
  prix_unitaire: number;
  quantite: number;
  sous_total: number;
};

type OrderHistory = {
  id: string;
  numero_commande: string;
  canal: string;
  adresse_livraison: string | null;
  table_numero: string | null;
  statut: string;
  total: number;
  created_at: string;
  commande_items?: OrderItem[];
};

const statusLabels: Record<string, string> = {
  "En attente": "Ap tann",
  "En préparation": "Ap prepare",
  "Prêt": "Pare",
  "En route": "Sou wout",
  "Livré": "Livre",
  Annulee: "Anile",
};

const statusStyles: Record<string, { badge: string; dot: string }> = {
  "En attente": { badge: "bg-amber-50 text-amber-700 ring-amber-200/70", dot: "bg-amber-500" },
  "En préparation": { badge: "bg-sky-50 text-sky-700 ring-sky-200/70", dot: "bg-sky-500" },
  "Prêt": { badge: "bg-violet-50 text-violet-700 ring-violet-200/70", dot: "bg-violet-500" },
  "En route": { badge: "bg-orange-50 text-orange-700 ring-orange-200/70", dot: "bg-orange-500" },
  "Livré": { badge: "bg-emerald-50 text-emerald-700 ring-emerald-200/70", dot: "bg-emerald-500" },
  Annulee: { badge: "bg-red-50 text-red-700 ring-red-200/70", dot: "bg-red-500" },
};

const canalInfo: Record<string, { label: string; icon: typeof Bike }> = {
  Livraison: { label: "Livrezon", icon: Bike },
  "A emporter": { label: "Pou pote ale", icon: ShoppingBag },
  Salle: { label: "Sou plas", icon: Store },
};

// Étapes du suivi (ordre)
const STEPS = ["En attente", "En préparation", "En route", "Livré"];
const STEP_LABELS = ["Resevwa", "Ap prepare", "Sou wout", "Livre"];

const ACTIVE = ["En attente", "En préparation", "Prêt", "En route"];

type Filter = "all" | "active" | "done" | "cancelled";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Tout" },
  { key: "active", label: "An kou" },
  { key: "done", label: "Livre" },
  { key: "cancelled", label: "Anile" },
];

const htg = (n: number) =>
  `${new Intl.NumberFormat("fr-FR").format(Math.round(n))} HTG`;

function stepIndex(statut: string) {
  if (statut === "Prêt") return 1; // prêt = fin de préparation
  return STEPS.indexOf(statut);
}

function OrderProgress({ statut }: { statut: string }) {
  if (statut === "Annulee") return null;
  const current = stepIndex(statut);
  return (
    <ol className="flex items-center" aria-label="Etap kòmann lan">
      {STEP_LABELS.map((label, i) => {
        const done = i <= current;
        return (
          <li key={label} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center gap-1.5">
              <span
                className={`grid size-5 place-items-center rounded-full text-[10px] font-black transition ${
                  done ? "bg-brand-500 text-white" : "bg-gray-100 text-gray-400"
                } ${i === current && statut !== "Livré" ? "ring-4 ring-brand-500/15" : ""}`}
              >
                {i + 1}
              </span>
              <span
                className={`whitespace-nowrap text-[10px] font-bold sm:text-[11px] ${
                  done ? "text-[#101828]" : "text-[#98A2B3]"
                }`}
              >
                {label}
              </span>
            </div>
            {i < STEP_LABELS.length - 1 && (
              <span
                aria-hidden
                className={`mx-1 mb-5 h-0.5 flex-1 rounded-full ${
                  i < current ? "bg-brand-500" : "bg-gray-100"
                }`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default function HistoriquePage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<OrderHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [demo, setDemo] = useState(false);

  // Mode démo (développement uniquement) : /historique?demo=1
  useEffect(() => {
    if (
      process.env.NODE_ENV === "development" &&
      new URLSearchParams(window.location.search).has("demo")
    ) {
      setDemo(true);
      setOrders(MOCK_ORDERS);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user || demo) return;

    const fetchOrders = async () => {
      setLoading(true);
      setError("");

      const { data, error: fetchError } = await supabase
        .from("commandes")
        .select(
          "id, numero_commande, canal, adresse_livraison, table_numero, statut, total, created_at, commande_items(id, nom_plat, prix_unitaire, quantite, sous_total)",
        )
        .eq("client_user_id", user.id)
        .order("created_at", { ascending: false });

      if (fetchError) {
        setError("Nou pa ka chaje istorik kòmann ou yo pou kounye a.");
        setOrders([]);
      } else {
        setOrders((data || []) as OrderHistory[]);
      }

      setLoading(false);
    };

    fetchOrders();
  }, [user, demo]);

  const stats = useMemo(() => {
    const valid = orders.filter((o) => o.statut !== "Annulee");
    return {
      count: orders.length,
      spent: valid.reduce((s, o) => s + Number(o.total || 0), 0),
      last: orders[0]?.created_at ?? null,
    };
  }, [orders]);

  const counts: Record<Filter, number> = {
    all: orders.length,
    active: orders.filter((o) => ACTIVE.includes(o.statut)).length,
    done: orders.filter((o) => o.statut === "Livré").length,
    cancelled: orders.filter((o) => o.statut === "Annulee").length,
  };

  const visible = orders.filter((o) =>
    filter === "all"
      ? true
      : filter === "active"
        ? ACTIVE.includes(o.statut)
        : filter === "done"
          ? o.statut === "Livré"
          : o.statut === "Annulee",
  );

  return (
    <div className="mx-auto max-w-5xl space-y-8 py-4 md:py-8">
      {demo && (
        <p className="rounded-xl border border-dashed border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-bold text-amber-800">
          Mòd demo: done sa yo se fo done pou tès lokal sèlman.
        </p>
      )}

      {/* En-tête */}
      <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-brand-600">
            <ReceiptText size={14} />
            Kont mwen
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-[#101828] md:text-4xl">
            Istorik kòmann
          </h1>
          <p className="mt-2 text-sm font-medium text-[#667085] md:text-base">
            Tout kòmann ou te pase sou TaïTaï, ak eta yo an tan reyèl.
          </p>
        </div>

        <Link
          href={demo ? "/suivi?demo=1" : "/suivi"}
          className="inline-flex items-center justify-center gap-2 self-start rounded-xl bg-[#101828] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-brand-500 md:self-auto"
        >
          <MapPin size={16} />
          Swiv yon kòmann
        </Link>
      </header>

      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Ap chaje">
          <div className="grid grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-gray-100" />
            ))}
          </div>
          {[0, 1].map((i) => (
            <div key={i} className="h-52 animate-pulse rounded-2xl bg-white ring-1 ring-gray-100" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-100 bg-red-50 p-8 text-center font-bold text-red-600">
          {error}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-gray-100 bg-white px-6 py-14 text-center shadow-sm">
          <div className="mx-auto mb-5 grid size-16 place-items-center rounded-2xl bg-brand-500/10 text-brand-500">
            <Package size={30} />
          </div>
          <h2 className="text-xl font-black text-[#101828]">Ou poko gen kòmann</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm font-medium text-[#667085]">
            Lè ou pase yon kòmann, l ap parèt isit la avèk tout detay li ak eta li.
          </p>
          <Link
            href="/menu"
            className="mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#101828]"
          >
            <UtensilsCrossed size={16} />
            Gade meni an
          </Link>
        </div>
      ) : (
        <>
          {/* Résumé */}
          <section className="grid grid-cols-3 gap-2 sm:gap-4" aria-label="Rezime">
            {[
              { icon: ReceiptText, label: "Kòmann", value: String(stats.count) },
              { icon: Wallet, label: "Total depanse", value: htg(stats.spent) },
              {
                icon: CalendarDays,
                label: "Dènye kòmann",
                value: stats.last
                  ? new Date(stats.last).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })
                  : "—",
              },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-2xl border border-gray-100 bg-white p-3 shadow-sm sm:p-5">
                <div className="mb-2 grid size-8 place-items-center rounded-lg bg-brand-500/10 text-brand-600 sm:size-9">
                  <Icon size={16} />
                </div>
                <p className="text-[11px] font-bold text-[#667085] sm:text-xs">{label}</p>
                <p className="mt-0.5 truncate text-sm font-black text-[#101828] sm:text-xl">{value}</p>
              </div>
            ))}
          </section>

          {/* Filtres */}
          <div role="tablist" aria-label="Filtre kòmann" className="flex gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1 no-scrollbar sm:inline-flex">
            {FILTERS.map(({ key, label }) => (
              <button
                key={key}
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-bold transition sm:flex-none ${
                  filter === key ? "bg-white text-[#101828] shadow-sm" : "text-[#667085] hover:text-[#101828]"
                }`}
              >
                {label}
                <span
                  className={`rounded-md px-1.5 text-[11px] ${
                    filter === key ? "bg-brand-500/10 text-brand-600" : "bg-gray-200/70 text-[#667085]"
                  }`}
                >
                  {counts[key]}
                </span>
              </button>
            ))}
          </div>

          {/* Liste */}
          {visible.length === 0 ? (
            <p className="rounded-2xl border border-gray-100 bg-white p-8 text-center text-sm font-medium text-[#667085]">
              Pa gen kòmann nan kategori sa a.
            </p>
          ) : (
            <div className="space-y-4">
              {visible.map((order) => {
                const style = statusStyles[order.statut] ?? {
                  badge: "bg-gray-100 text-gray-700 ring-gray-200",
                  dot: "bg-gray-400",
                };
                const canal = canalInfo[order.canal] ?? { label: order.canal, icon: ShoppingBag };
                const CanalIcon = canal.icon;
                const date = new Date(order.created_at);
                const items = order.commande_items ?? [];
                const isActive = ACTIVE.includes(order.statut);

                return (
                  <article
                    key={order.id}
                    className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition hover:border-gray-200 hover:shadow-md"
                  >
                    {/* En-tête de la commande */}
                    <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-mono text-base font-bold tracking-tight text-[#101828] sm:text-lg">
                            {order.numero_commande}
                          </h2>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${style.badge}`}
                          >
                            <span className={`size-1.5 rounded-full ${style.dot} ${isActive ? "animate-pulse" : ""}`} />
                            {statusLabels[order.statut] || order.statut}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#667085] sm:text-sm">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays size={14} />
                            {date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Clock size={14} />
                            {date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <CanalIcon size={14} />
                            {canal.label}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#98A2B3]">Total</p>
                        <p className="text-lg font-black text-[#101828] sm:text-xl">{htg(order.total)}</p>
                      </div>
                    </div>

                    {/* Suivi */}
                    {isActive && (
                      <div className="px-4 pt-5 sm:px-6">
                        <OrderProgress statut={order.statut} />
                      </div>
                    )}

                    {/* Articles */}
                    <ul className="mx-4 mt-4 divide-y divide-gray-100 rounded-xl border border-gray-100 sm:mx-6">
                      {items.length > 0 ? (
                        items.map((it) => (
                          <li key={it.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-md bg-gray-100 px-1 text-xs font-black text-[#475467]">
                                {it.quantite}×
                              </span>
                              <span className="truncate font-semibold text-[#101828]">{it.nom_plat}</span>
                            </span>
                            <span className="shrink-0 font-bold tabular-nums text-[#475467]">{htg(it.sous_total)}</span>
                          </li>
                        ))
                      ) : (
                        <li className="px-3 py-2.5 text-sm font-medium text-[#667085]">Detay plat yo pa disponib.</li>
                      )}
                    </ul>

                    {/* Pied */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 bg-gray-50/60 px-4 py-3 sm:px-6">
                      <p className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-[#667085]">
                        {order.adresse_livraison ? (
                          <>
                            <MapPin size={14} className="shrink-0" />
                            <span className="truncate">{order.adresse_livraison}</span>
                          </>
                        ) : (
                          <>
                            {items.reduce((s, i) => s + i.quantite, 0)} atik
                          </>
                        )}
                      </p>
                      <Link
                        href={`/suivi?numero=${order.numero_commande}${demo ? "&demo=1" : ""}`}
                        className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-sm font-bold transition ${
                          isActive
                            ? "bg-brand-500 text-white hover:bg-[#101828]"
                            : "text-[#101828] ring-1 ring-gray-200 hover:ring-brand-500 hover:text-brand-600"
                        }`}
                      >
                        {isActive ? "Swiv an dirèk" : "Wè detay"}
                        <ChevronRight size={16} strokeWidth={2.5} />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
