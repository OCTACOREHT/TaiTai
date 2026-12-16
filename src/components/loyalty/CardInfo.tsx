"use client";

import { CircleAlert, X } from "lucide-react";
import { useRef, useState } from "react";
import type { LoyaltyClient } from "@/types/loyalty";

export default function CardInfo({
  token,
  client,
  onSave,
}: {
  token: string;
  client: LoyaltyClient;
  onSave: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        "/api/loyalty/card/" + encodeURIComponent(token),
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fields),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Envoi impossible.");
      dialog.current?.close();
      onSave();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi impossible.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        title="Mes informations"
        aria-label="Modifier mes informations"
        aria-haspopup="dialog"
        onClick={() => {
          setError("");
          dialog.current?.querySelector("form")?.reset();
          dialog.current?.showModal();
        }}
        className="grid size-10 cursor-pointer [corner-shape:round] place-items-center rounded-full border border-orange-100 bg-white text-orange-600 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:bg-orange-50 hover:shadow-md active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 dark:border-gray-700 dark:bg-gray-900 dark:text-orange-400"
      >
        <CircleAlert size={18} aria-hidden />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="info-heading"
        className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md rounded-3xl bg-white p-5 text-gray-900 shadow-xl backdrop:bg-gray-950/50 backdrop:backdrop-blur-sm dark:bg-gray-900 dark:text-white"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="info-heading" className="text-lg font-bold">
            Mes informations
          </h2>
          <button
            type="button"
            aria-label="Fermer"
            className="p-2"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <form onSubmit={submit}>
          <fieldset disabled={busy} className="grid min-w-0 grid-cols-2 gap-3">
            {(
              [
                ["first_name", "Prénom", "text"],
                ["last_name", "Nom", "text"],
                ["birth_date", "Date de naissance", "date"],
                ["phone", "Téléphone / WhatsApp", "tel"],
                ["email", "E-mail", "email"],
              ] as const
            ).map(([name, label, type]) => (
              <label
                key={name}
                className={`min-w-0 text-sm font-medium ${type === "text" ? "" : "col-span-2"}`}
              >
                {label}
                <input
                  name={name}
                  type={type}
                  required={
                    name === "first_name" ||
                    (name === "last_name" && !!client.last_name) ||
                    (name === "birth_date" && !!client.birth_date)
                  }
                  maxLength={type === "tel" ? 30 : type === "email" ? 254 : 100}
                  defaultValue={
                    name === "birth_date"
                      ? (client.birth_date?.slice(0, 10) ?? "")
                      : (client[name] ?? "")
                  }
                  className="mt-1 block w-full min-w-0 rounded-xl border border-gray-300 bg-transparent px-3 py-2 text-base focus:border-orange-500 dark:border-gray-700"
                />
              </label>
            ))}
            {error && (
              <p role="alert" className="col-span-2 text-sm text-red-500">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="col-span-2 mt-2 rounded-xl bg-orange-500 p-3 font-semibold text-white disabled:opacity-60"
            >
              {busy ? "Enregistrement…" : "Enregistrer"}
            </button>
          </fieldset>
        </form>
      </dialog>
    </>
  );
}
