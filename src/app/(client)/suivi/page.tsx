"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase-client";
import { useAuth } from "@/context/AuthContext";
import { MOCK_ORDERS } from "@/lib/mock-orders";
import {
  ArrowLeft,
  Bike,
  CalendarDays,
  CheckCircle2,
  ChefHat,
  ChevronRight,
  CircleAlert,
  Clock,
  History,
  Loader2,
  MapPin,
  Package,
  Search,
  ShoppingBag,
  Store,
  Truck,
  XCircle,
} from "lucide-react";

type OrderItem = {
  id: string;
  nom_plat: string;
  prix_unitaire: number;
  quantite: number;
  sous_total: number;
};

type TrackedOrder = {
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

const ALL_STEPS = [
  { value: "En attente", label: "Kòmann resevwa", icon: Clock, desc: "Nou resevwa kòmann ou, l ap tann konfimasyon." },
  { value: "En préparation", label: "Ap prepare", icon: ChefHat, desc: "Ekip kwizin nan ap prepare plat ou yo." },
  { value: "Prêt", label: "Pare", icon: Package, desc: "Kòmann nan pare, n ap anbale li." },
  { value: "En route", label: "Sou wout", icon: Truck, desc: "Livrè a sou wout pou vin jwenn ou." },
  { value: "Livré", label: "Livre", icon: CheckCircle2, desc: "Kòmann nan rive. Bon apeti !" },
];

const ACTIVE = ["En attente", "En préparation", "Prêt", "En route"];

const htg = (n: number) => `${new Intl.NumberFormat("fr-FR").format(Math.round(Number(n) || 0))} HTG`;

function StatusBadge({ statut }: { statut: string }) {
  const style = statusStyles[statut] ?? { badge: "bg-gray-100 text-gray-700 ring-gray-200", dot: "bg-gray-400" };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${style.badge}`}>
      <span className={`size-1.5 rounded-full ${style.dot} ${ACTIVE.includes(statut) ? "animate-pulse" : ""}`} />
      {statusLabels[statut] || statut}
    </span>
  );
}

export default function SuiviPage() {
  const { user } = useAuth();
  const [numero, setNumero] = useState("");
  const [commande, setCommande] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<TrackedOrder[]>([]);
  const [demo, setDemo] = useState(false);

  // Mode démo (développement uniquement) : /suivi?demo=1
  useEffect(() => {
    if (
      process.env.NODE_ENV === "development" &&
      new URLSearchParams(window.location.search).has("demo")
    ) {
      setDemo(true);
      setHistory(MOCK_ORDERS.slice(0, 5));
      const numeroParam = new URLSearchParams(window.location.search).get("numero");
      if (numeroParam) {
        const found = MOCK_ORDERS.find((o) => o.numero_commande === numeroParam.toUpperCase());
        if (found) {
          setNumero(found.numero_commande);
          setCommande(found);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!user || demo) return;

    const fetchUserOrders = async () => {
      const { data, error } = await supabase
        .from("commandes")
        .select("id, numero_commande, canal, adresse_livraison, table_numero, statut, total, created_at")
        .eq("client_user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(5);

      if (!error && data) setHistory(data as TrackedOrder[]);
    };

    fetchUserOrders();
  }, [user, demo]);

  const handleSearch = async (e?: React.FormEvent, manualNumero?: string) => {
    e?.preventDefault();

    let searchNum = (manualNumero || numero).trim().toUpperCase();
    if (!searchNum) return;
    if (/^\d{4}$/.test(searchNum)) searchNum = `TT-${searchNum}`;

    setError("");

    if (demo) {
      const found = MOCK_ORDERS.find((o) => o.numero_commande === searchNum);
      if (found) {
        setCommande(found);
        setNumero(searchNum);
      } else {
        setCommande(null);
        setError("Nou pa jwenn kòmann sa a. Verifye nimewo a.");
      }
      return;
    }

    if (!user) return;
    setLoading(true);

    const { data, error: fetchError } = await supabase
      .from("commandes")
      .select("*, commande_items(id, nom_plat, prix_unitaire, quantite, sous_total)")
      .eq("numero_commande", searchNum)
      .eq("client_user_id", user.id)
      .maybeSingle();

    if (fetchError) {
      setError("Gen yon erè ki pase pandan rechèch la.");
    } else if (!data) {
      setError("Nou pa jwenn kòmann sa a. Verifye nimewo a.");
      setCommande(null);
    } else {
      setCommande(data as TrackedOrder);
      setNumero(searchNum);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!user || demo || typeof window === "undefined") return;
    const numeroParam = new URLSearchParams(window.location.search).get("numero");
    if (numeroParam) {
      setNumero(numeroParam);
      handleSearch(undefined, numeroParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, demo]);

  // Mise à jour en temps réel du statut
  useEffect(() => {
    if (!commande || demo) return;

    const channel = supabase
      .channel(`tracking-${commande.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "commandes", filter: `id=eq.${commande.id}` },
        (payload) => {
          // on garde les articles déjà chargés
          setCommande((prev) => (prev ? { ...prev, ...(payload.new as Partial<TrackedOrder>) } : prev));
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commande?.id, demo]);

  // Étapes : pas d'étape "Sou wout" pour une commande sur place / à emporter
  const isDelivery = commande?.canal === "Livraison" || commande?.statut === "En route";
  const steps = ALL_STEPS.filter((s) => isDelivery || s.value !== "En route");
  const currentStepIndex = steps.findIndex((s) => s.value === commande?.statut);
  const cancelled = commande?.statut === "Annulee";
  const currentStep = steps[currentStepIndex];

  return (
    <div className="mx-auto max-w-3xl space-y-8 py-4 md:py-8">
      {demo && (
        <p className="rounded-xl border border-dashed border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-bold text-amber-800">
          Mòd demo: done sa yo se fo done pou tès lokal sèlman.
        </p>
      )}

      {/* En-tête */}
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-brand-600">
            <MapPin size={14} />
            An tan reyèl
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-[#101828] md:text-4xl">Swiv kòmann</h1>
          <p className="mt-2 text-sm font-medium text-[#667085] md:text-base">
            Antre nimewo kòmann ou pou wè kote li ye kounye a.
          </p>
        </div>
        <Link
          href={demo ? "/historique?demo=1" : "/historique"}
          className="inline-flex items-center gap-2 self-start rounded-xl px-4 py-2.5 text-sm font-bold text-[#101828] ring-1 ring-gray-200 transition hover:text-brand-600 hover:ring-brand-500 sm:self-auto"
        >
          <History size={16} />
          Istorik kòmann
        </Link>
      </header>

      {/* Recherche */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
        <form onSubmit={handleSearch} className="flex flex-col gap-3 sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">Nimewo kòmann</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#98A2B3]" size={18} />
            <input
              type="text"
              placeholder="Egzanp: TT-1234"
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-gray-50/60 py-3 pl-11 pr-4 font-mono text-base font-bold uppercase tracking-wide text-[#101828] transition placeholder:font-sans placeholder:font-medium placeholder:normal-case placeholder:tracking-normal placeholder:text-[#98A2B3] focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/15"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#101828] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-brand-500 disabled:opacity-60 sm:min-w-36"
          >
            {loading ? <Loader2 className="animate-spin" size={18} /> : <>Swiv <ChevronRight size={16} strokeWidth={2.5} /></>}
          </button>
        </form>
        <p className="mt-2.5 text-xs font-medium text-[#98A2B3]">
          Ou jwenn nimewo a nan mesaj konfimasyon an. 4 chif yo sifi (egz. 1234).
        </p>

        {error && (
          <p role="alert" className="mt-4 flex items-center gap-2 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-bold text-red-600">
            <CircleAlert size={16} className="shrink-0" />
            {error}
          </p>
        )}

        {/* Kòmann resan */}
        {!commande && history.length > 0 && (
          <div className="mt-5 border-t border-gray-100 pt-4">
            <h2 className="mb-2 text-xs font-black uppercase tracking-wider text-[#98A2B3]">Kòmann resan</h2>
            <ul className="divide-y divide-gray-100">
              {history.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => handleSearch(undefined, h.numero_commande)}
                    className="group flex w-full items-center justify-between gap-3 rounded-lg px-2 py-3 text-left transition hover:bg-gray-50"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-500/10 text-brand-600">
                        <Package size={17} />
                      </span>
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[#101828]">{h.numero_commande}</span>
                          <StatusBadge statut={h.statut} />
                        </span>
                        <span className="mt-0.5 block text-xs font-medium text-[#667085]">
                          {new Date(h.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} · {htg(h.total)}
                        </span>
                      </span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-[#98A2B3] transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Commande suivie */}
      {commande && (() => {
        const canal = canalInfo[commande.canal] ?? { label: commande.canal, icon: ShoppingBag };
        const CanalIcon = canal.icon;
        const date = new Date(commande.created_at);
        const items = commande.commande_items ?? [];
        const isActive = ACTIVE.includes(commande.statut);
        const CurrentIcon = cancelled ? XCircle : currentStep?.icon ?? Clock;

        return (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Résumé + statut actuel */}
            <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-mono text-lg font-bold tracking-tight text-[#101828]">{commande.numero_commande}</h2>
                    <StatusBadge statut={commande.statut} />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#667085] sm:text-sm">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays size={14} />
                      {date.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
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
                  <p className="text-xl font-black text-[#101828]">{htg(commande.total)}</p>
                </div>
              </div>

              <div
                className={`mx-4 my-4 flex items-center gap-4 rounded-xl p-4 sm:mx-6 ${
                  cancelled ? "bg-red-50" : commande.statut === "Livré" ? "bg-emerald-50" : "bg-brand-500/10"
                }`}
              >
                <span
                  className={`grid size-12 shrink-0 place-items-center rounded-xl text-white ${
                    cancelled ? "bg-red-500" : commande.statut === "Livré" ? "bg-emerald-500" : "bg-brand-500"
                  }`}
                >
                  <CurrentIcon size={24} />
                </span>
                <div className="min-w-0">
                  <p className="font-black text-[#101828]">
                    {cancelled ? "Kòmann anile" : currentStep?.label ?? statusLabels[commande.statut] ?? commande.statut}
                  </p>
                  <p className="text-sm font-medium text-[#475467]">
                    {cancelled ? "Kòmann sa a te anile. Kontakte nou si ou gen kesyon." : currentStep?.desc}
                  </p>
                </div>
                {isActive && !demo && (
                  <span className="ml-auto hidden shrink-0 items-center gap-1.5 text-xs font-bold text-emerald-700 sm:inline-flex">
                    <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
                    An dirèk
                  </span>
                )}
              </div>
            </section>

            {/* Étapes */}
            {!cancelled && (
              <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
                <h3 className="mb-4 text-xs font-black uppercase tracking-wider text-[#98A2B3]">Etap yo</h3>
                <ol>
                  {steps.map((step, idx) => {
                    const done = idx < currentStepIndex || commande.statut === "Livré";
                    const current = idx === currentStepIndex && commande.statut !== "Livré";
                    const Icon = step.icon;
                    const last = idx === steps.length - 1;
                    return (
                      <li key={step.value} className="relative flex gap-4 pb-6 last:pb-0">
                        {!last && (
                          <span
                            aria-hidden
                            className={`absolute left-[17px] top-9 h-[calc(100%-2.25rem)] w-0.5 rounded-full ${
                              idx < currentStepIndex ? "bg-brand-500" : "bg-gray-100"
                            }`}
                          />
                        )}
                        <span
                          className={`relative z-10 grid size-9 shrink-0 place-items-center rounded-full transition ${
                            done
                              ? "bg-brand-500 text-white"
                              : current
                                ? "bg-white text-brand-600 ring-2 ring-brand-500 ring-offset-2"
                                : "bg-gray-100 text-[#98A2B3]"
                          }`}
                        >
                          {done ? <CheckCircle2 size={18} /> : <Icon size={17} />}
                        </span>
                        <div className="pt-1.5">
                          <p
                            className={`text-sm font-bold ${
                              done || current ? "text-[#101828]" : "text-[#98A2B3]"
                            }`}
                          >
                            {step.label}
                            {current && (
                              <span className="ml-2 rounded-md bg-brand-500/10 px-1.5 py-0.5 text-[10px] font-black uppercase text-brand-600">
                                Kounye a
                              </span>
                            )}
                          </p>
                          <p className={`mt-0.5 text-xs font-medium ${done || current ? "text-[#667085]" : "text-[#98A2B3]/80"}`}>
                            {step.desc}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {/* Détail + adresse */}
            <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              <h3 className="px-4 pt-4 text-xs font-black uppercase tracking-wider text-[#98A2B3] sm:px-6">Detay kòmann</h3>
              <ul className="mx-4 mt-3 divide-y divide-gray-100 rounded-xl border border-gray-100 sm:mx-6">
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
              <div className="mt-4 flex items-start gap-3 border-t border-gray-100 bg-gray-50/60 px-4 py-3.5 sm:px-6">
                <MapPin size={18} className="mt-0.5 shrink-0 text-brand-600" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#98A2B3]">
                    {commande.canal === "Livraison" ? "Adrès livrezon" : "Kote pou resevwa"}
                  </p>
                  <p className="text-sm font-bold text-[#101828]">
                    {commande.adresse_livraison ||
                      (commande.canal === "A emporter"
                        ? "Vin chèche l nan restoran an"
                        : commande.table_numero
                          ? `Sou plas · Tab ${commande.table_numero}`
                          : "Sou plas (sal)")}
                  </p>
                </div>
              </div>
            </section>

            <button
              type="button"
              onClick={() => {
                setCommande(null);
                setError("");
              }}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#667085] transition hover:text-[#101828]"
            >
              <ArrowLeft size={16} />
              Swiv yon lòt kòmann
            </button>
          </div>
        );
      })()}
    </div>
  );
}
