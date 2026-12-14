"use client";

import { useCallback, useEffect, useState } from "react";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    __taitaiInstallPrompt?: BeforeInstallPromptEvent | null;
    __taitaiInstalled?: boolean;
  }
}

const listeners = new Set<() => void>();
let initialized = false;

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

export function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

export type PwaPlatformInfo = {
  isIos: boolean;
  isAndroid: boolean;
  isSafari: boolean;
  isInAppBrowser: boolean;
};

export function detectPwaPlatform(): PwaPlatformInfo {
  if (typeof window === "undefined") {
    return {
      isIos: false,
      isAndroid: false,
      isSafari: false,
      isInAppBrowser: false,
    };
  }
  const ua = window.navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isInAppBrowser =
    /FBAN|FBAV|Instagram|WhatsApp|Line|Snapchat|TikTok|wv\)/i.test(ua);
  const isSafari =
    isIos &&
    /Safari/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua) &&
    !isInAppBrowser;

  return { isIos, isAndroid, isSafari, isInAppBrowser };
}

export function initPwaInstallCapture() {
  if (typeof window === "undefined" || initialized) return;
  initialized = true;

  if (isStandaloneMode()) {
    window.__taitaiInstalled = true;
  }

  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    window.__taitaiInstallPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener("appinstalled", () => {
    window.__taitaiInstalled = true;
    window.__taitaiInstallPrompt = null;
    notifyListeners();
  });

  const media = window.matchMedia("(display-mode: standalone)");
  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", (ev) => {
      if (ev.matches) {
        window.__taitaiInstalled = true;
        window.__taitaiInstallPrompt = null;
      }
      notifyListeners();
    });
  }
}

export async function ensureServiceWorkerReady(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration("/");
    if (!existing) {
      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    }
    return await navigator.serviceWorker.ready;
  } catch (err) {
    console.error("[PWA] Service Worker indisponible:", err);
    return null;
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function usePwaInstall() {
  const [canNativePrompt, setCanNativePrompt] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [platform, setPlatform] = useState<PwaPlatformInfo>({
    isIos: false,
    isAndroid: false,
    isSafari: false,
    isInAppBrowser: false,
  });

  useEffect(() => {
    initPwaInstallCapture();
    setPlatform(detectPwaPlatform());

    const sync = () => {
      setIsInstalled(Boolean(window.__taitaiInstalled) || isStandaloneMode());
      setCanNativePrompt(Boolean(window.__taitaiInstallPrompt));
    };

    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<"accepted" | "dismissed" | "manual"> => {
    const promptEvent =
      typeof window !== "undefined" ? window.__taitaiInstallPrompt : null;
    if (!promptEvent) {
      return "manual";
    }
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") {
        window.__taitaiInstallPrompt = null;
        window.__taitaiInstalled = true;
        notifyListeners();
        return "accepted";
      }
      // Sur Chrome, un événement beforeinstallprompt utilisé une fois ne peut plus être rappelé
      window.__taitaiInstallPrompt = null;
      notifyListeners();
      return "dismissed";
    } catch {
      return "manual";
    }
  }, []);

  return {
    canNativePrompt,
    isInstalled,
    platform,
    triggerInstall,
  };
}
