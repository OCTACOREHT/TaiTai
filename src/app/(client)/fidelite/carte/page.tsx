"use client";

import LoyaltyRegistrationPage from "../inscription/page";
import { useAuth } from "@/context/AuthContext";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function LoyaltyCardEntryPage() {
  const router = useRouter();

  const { user, loading } = useAuth();
  useEffect(() => {
    if (loading || user) return;
    const savedToken =
      !user && typeof window !== "undefined"
        ? window.localStorage.getItem("taitai-loyalty-token")
        : null;

    if (savedToken) {
      router.replace(`/fidelite/carte/${encodeURIComponent(savedToken)}`);
    } else {
      router.replace("/fidelite/inscription");
    }
  }, [router, user, loading]);

  if (user && !loading) return <LoyaltyRegistrationPage />;
  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
    </div>
  );
}
