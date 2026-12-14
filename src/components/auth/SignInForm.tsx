"use client";

import { canAccessAdminPath, getDefaultAdminPath } from "@/lib/admin-access";
import { setAdminSession, verifyAdminPassword } from "@/lib/admin-auth";
import { getAdminPasswordByEmail } from "@/lib/admin-passwords";
import { getStoredTeamUsers } from "@/lib/admin-team";
import { supabase } from "@/lib/supabase-client";
import type { CmsUser, UserRole } from "@/types/cms";
import bcrypt from "bcryptjs";
import { Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import React, { useEffect, useState } from "react";

export default function SignInForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [nextPath, setNextPath] = useState("/dashboard");
  const [error, setError] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;

    const next = new URLSearchParams(window.location.search).get("next");
    setNextPath(next || "/dashboard");
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    const normalizedEmail = email.trim().toLowerCase();
    
    // 1. Vérifier si c'est un compte super admin / proprietaire (table admin_passwords)
    try {
      const isValid = await verifyAdminPassword(normalizedEmail, password);
      
      if (isValid) {
        const adminPass = await getAdminPasswordByEmail(normalizedEmail);
        
        // Nom d'affichage
        let displayName = "TaïTaï Admin";
        if (normalizedEmail !== "taitai@gmail.com") {
          const prefix = normalizedEmail.split("@")[0];
          displayName = prefix.split(".").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
        }

        const ownerUser = {
          id: adminPass?.id || "owner-01",
          name: displayName,
          email: normalizedEmail,
          password: password,
          role: "super_admin" as const,
          title: "Proprietaire",
          avatar: "/images/user/owner.jpg",
          bio: "Gestionnaire principal TaïTaï",
          active: true,
          lastLoginAt: new Date().toISOString(),
        };

        const destination = canAccessAdminPath(nextPath, ownerUser.role)
          ? nextPath
          : getDefaultAdminPath(ownerUser.role);

        setAdminSession({ token: "taitai-session-active", user: ownerUser }, remember);
        window.location.href = destination;
        return;
      }
    } catch (passErr) {
      console.error("Erreur vérification admin_passwords:", passErr);
    }
    
    // Vérifier les membres de l'équipe dans Supabase
    try {
      const { data: dbUser, error: dbError } = await supabase
        .from("admin_users")
        .select("*")
        .eq("email", normalizedEmail)
        .eq("active", true)
        .maybeSingle();

      if (dbUser && dbUser.password_hash) {
        let passwordValid = false;
        const hash = dbUser.password_hash;
        if (hash.startsWith("$2a$") || hash.startsWith("$2b$") || hash.startsWith("$2y$")) {
          passwordValid = await bcrypt.compare(password, hash);
        } else {
          passwordValid = password === hash;
        }

        if (passwordValid) {
          const teamUser: CmsUser = {
            id: dbUser.id,
            name: dbUser.name,
            email: dbUser.email,
            password: "",
            role: dbUser.role as UserRole,
            title: dbUser.title || (dbUser.role === "admin" ? "Administrateur" : "Caissier"),
            avatar: dbUser.avatar || "/images/user/owner.jpg",
            bio: dbUser.bio || "",
            active: dbUser.active,
            lastLoginAt: new Date().toISOString(),
          };

          // Mettre à jour last_login_at en arrière-plan
          supabase
            .from("admin_users")
            .update({ last_login_at: new Date().toISOString() })
            .eq("id", dbUser.id)
            .then(() => {});

          const destination = canAccessAdminPath(nextPath, teamUser.role)
            ? nextPath
            : getDefaultAdminPath(teamUser.role);

          setAdminSession({ token: "taitai-session-active", user: teamUser }, remember);
          window.location.href = destination;
          return;
        }
      }
    } catch (dbErr) {
      console.error("Erreur vérification Supabase équipe:", dbErr);
    }

    // Vérifier les membres de l'équipe en local storage (fallback pour compatibilité)
    const teamUser = getStoredTeamUsers().find(
      (user) => user.active && user.email.toLowerCase() === normalizedEmail && user.password === password,
    );

    if (teamUser) {
      const destination = canAccessAdminPath(nextPath, teamUser.role)
        ? nextPath
        : getDefaultAdminPath(teamUser.role);

      setAdminSession({ token: "taitai-session-active", user: teamUser }, remember);
      window.location.href = destination;
      return;
    }

    setTimeout(() => {
      setError("Identifiants incorrects. Veuillez reessayer.");
      setSubmitting(false);
    }, 600);
  };

  return (
    <div className="w-full">
      <div className="mx-auto flex w-full max-w-md flex-col justify-center">
        <div className="mb-8 flex justify-center">
          <Image
            src="/images/logo/tailogo.png"
            alt="TaïTaï"
            width={180}
            height={72}
            priority
            className="h-auto w-44 object-contain"
          />
        </div>
        <h1 className="sr-only">Connexion TaïTaï</h1>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Email
            </label>
            <input
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              type="email"
              placeholder="taitai@gmail.com"
              className="h-11 w-full rounded-lg border border-gray-300 bg-white px-4 text-sm text-gray-900 shadow-theme-xs outline-hidden transition focus:border-brand-300 focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Mot de passe
            </label>
            <div className="relative">
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type={showPassword ? "text" : "password"}
                placeholder="Mot de passe"
                className="h-11 w-full rounded-lg border border-gray-300 bg-white pl-4 pr-11 text-sm text-gray-900 shadow-theme-xs outline-hidden transition focus:border-brand-300 focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 transition hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 px-4 py-3 dark:border-gray-800">
            <span className="text-sm text-gray-700 dark:text-gray-300">Garder la session ouverte</span>
            <button
              type="button"
              onClick={() => setRemember((value) => !value)}
              className={`relative h-6 w-11 rounded-full transition ${
                remember ? "bg-brand-500" : "bg-gray-300 dark:bg-gray-700"
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                  remember ? "left-[22px]" : "left-0.5"
                }`}
              />
            </button>
          </label>

          {error && (
            <div className="rounded-lg bg-error-50 p-3 text-sm text-error-600 dark:bg-error-500/10 dark:text-error-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-brand-500 px-4 text-sm font-medium text-white shadow-theme-xs transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:bg-brand-300"
          >
            {submitting ? "Ouverture..." : "Entrer dans le dashboard"}
          </button>
        </form>
      </div>
    </div>
  );
}