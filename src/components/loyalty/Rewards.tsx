import styles from "./StampGrid.module.css";
import { Gift, Check } from "lucide-react";
import { useState } from "react";
import type { LoyaltyClient, Reward } from "@/types/loyalty";
import { resolveRewards, validRewards } from "@/lib/rewards";

export function RewardEditor({
  rows,
  onChange,
  limit,
  defaults,
}: {
  rows: Reward[];
  onChange: (r: Reward[]) => void;
  limit: number;
  defaults?: Reward[];
}) {
  const numbers = Array.from(
    { length: Math.min(50, Math.max(0, limit)) },
    (_, i) => i + 1,
  );
  const free = numbers.find((n) => !rows.some((r) => r.stamp === n));
  const field =
    "rounded-lg border border-gray-300 p-2 bg-white dark:bg-gray-900 dark:border-gray-700";
  return (
    <div className="space-y-3 text-sm text-gray-800 dark:text-gray-100">
      <h3 className="font-semibold">
        {defaults ? "Récompenses personnalisées" : "Récompenses pour tous"}
      </h3>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {defaults
          ? "Choisissez un tampon pour remplacer son texte ou ajouter un avantage. Supprimez la ligne pour revenir au programme commun."
          : "Ajoutez un texte par tampon. Les paliers intermédiaires ne retirent aucun tampon."}
      </p>
      {rows.map((r, i) => {
        const update = (patch: Partial<Reward>) =>
          onChange(
            rows.map((item, j) => (i === j ? { ...item, ...patch } : item)),
          );
        const original = defaults?.find((d) => d.stamp === r.stamp);
        return (
          <div key={i} className="space-y-1">
            <div className="flex items-start gap-2">
              <select
                aria-label="Numéro du tampon"
                className={field}
                value={r.stamp}
                onChange={(e) => update({ stamp: Number(e.target.value) })}
              >
                {r.stamp > limit && (
                  <option value={r.stamp}>⚠ {r.stamp}</option>
                )}
                {numbers.map((n) => (
                  <option
                    key={n}
                    value={n}
                    disabled={rows.some(
                      (other, j) => j !== i && other.stamp === n,
                    )}
                  >
                    N° {n}
                  </option>
                ))}
              </select>
              <textarea
                required
                maxLength={300}
                rows={2}
                aria-label={`Récompense du tampon ${r.stamp}`}
                placeholder="Ex. Livraison gratuite"
                className={field + " min-w-0 flex-1"}
                value={r.text}
                onChange={(e) => update({ text: e.target.value })}
              />
              <button
                type="button"
                aria-label={`Supprimer le palier ${r.stamp}`}
                className="p-2 text-lg text-red-500"
                onClick={() => onChange(rows.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </div>
            {original && (
              <p className="break-words text-xs">
                Par défaut · {original.text}
              </p>
            )}
          </div>
        );
      })}
      {free && (
        <button
          type="button"
          className="font-semibold text-brand-600"
          onClick={() => onChange([...rows, { stamp: free, text: "" }])}
        >
          + {defaults ? "Personnaliser un tampon" : "Ajouter un palier"}
        </button>
      )}
      {!validRewards(rows, limit) && (
        <p className="text-red-500">
          Complétez chaque texte et choisissez des numéros distincts entre 1 et{" "}
          {limit}.
        </p>
      )}
    </div>
  );
}

type GridProps = { client: LoyaltyClient; defaults: Reward[]; limit: number };

export function StampGrid({
  client,
  defaults,
  limit,
  onSelect,
  selected,
}: GridProps & { onSelect?: (stamp: number) => void; selected?: number }) {
  const rewards = resolveRewards(defaults, client.reward_overrides, limit);
  return (
    <div className={styles.grid}>
      {Array.from({ length: limit }, (_, i) => {
        const stamp = i + 1;
        const reward = rewards.find((r) => r.stamp === stamp);
        const filled = stamp <= client.stamps_count;
        const Cell = onSelect ? "button" : "div";
        return (
          <Cell
            key={stamp}
            type={onSelect ? "button" : undefined}
            aria-label={`Tampon ${stamp}${filled ? ", atteint" : ""}${reward ? ", " + reward.text : ""}${onSelect ? ", modifier" : ""}`}
            aria-expanded={onSelect ? selected === stamp : undefined}
            onClick={onSelect ? () => onSelect(stamp) : undefined}
            className={styles.slot}
          >
            <span
              className={styles.ticket}
              data-earned={filled}
              data-reward={!!reward}
            >
              <span className={styles.serial}>
                {filled && <Check size={16} strokeWidth={3.5} aria-hidden />}
                {String(stamp).padStart(2, "0")}
                {reward && <Gift size={15} strokeWidth={2.3} aria-hidden />}
              </span>
              {reward && (
                <span lang="fr" className={styles.caption}>
                  {reward.text}
                </span>
              )}
            </span>
          </Cell>
        );
      })}
    </div>
  );
}

export function ClientRewards({
  client,
  defaults,
  limit,
  onSave,
}: GridProps & { onSave: (c: LoyaltyClient) => void }) {
  const [stamp, select] = useState(0);
  const [text, setText] = useState("");
  const rows = resolveRewards([], client.reward_overrides, limit);
  const original = defaults.find((r) => r.stamp === stamp);
  const custom = rows.find((r) => r.stamp === stamp);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save(reset = false) {
    const next = rows.filter((r) => r.stamp !== stamp);
    if (!reset) next.push({ stamp, text: text.trim() });
    setMessage("");
    setBusy(true);
    try {
      const res = await fetch("/api/loyalty/clients/" + client.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reward_overrides: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onSave(data.client);
      select(0);
      setMessage("Récompenses enregistrées.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Échec de l’enregistrement.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset
      disabled={busy}
      className="mb-4 min-w-0 space-y-2 text-sm text-gray-800 dark:text-gray-100"
    >
      <StampGrid
        client={client}
        defaults={defaults}
        limit={limit}
        selected={stamp}
        onSelect={(n) => {
          select(stamp === n ? 0 : n);
          setMessage("");
          setText(
            resolveRewards(defaults, rows, limit).find((r) => r.stamp === n)
              ?.text ?? "",
          );
        }}
      />
      {stamp === 0 ? (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Sélectionnez un tampon pour personnaliser sa récompense.
        </p>
      ) : (
        <div className="space-y-2 rounded-xl border border-orange-200 p-3">
          <label className="block font-semibold">
            Tampon {stamp} · {custom ? "Personnalisé" : "Personnaliser"}
            <textarea
              className="mt-2 block w-full rounded-lg border border-gray-300 bg-white p-2 font-normal dark:bg-gray-900"
              maxLength={300}
              rows={2}
              placeholder="Ex. Livraison gratuite"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          {original && (
            <p className="text-xs [overflow-wrap:anywhere]">
              Par défaut · {original.text}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              disabled={!text.trim()}
              onClick={() => save()}
              className="rounded-lg bg-brand-500 px-3 py-2 font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Enregistrement…" : "Enregistrer"}
            </button>
            <button
              type="button"
              onClick={() => {
                select(0);
                setMessage("");
              }}
            >
              Annuler
            </button>
            {custom && (
              <button
                type="button"
                className="text-red-500"
                onClick={() => save(true)}
              >
                {original
                  ? "Rétablir le texte par défaut"
                  : "Supprimer la récompense"}
              </button>
            )}
          </div>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </fieldset>
  );
}
