"use client";

import { useEffect } from "react";
import { ensureServiceWorkerReady, initPwaInstallCapture } from "@/lib/pwa-install";

const EARLY_CAPTURE_SCRIPT = `
(function(){
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', function(e) {
    e.preventDefault();
    window.__taitaiInstallPrompt = e;
  });
  window.addEventListener('appinstalled', function() {
    window.__taitaiInstalled = true;
    window.__taitaiInstallPrompt = null;
  });
})();
`;

export default function PwaRegister() {
  useEffect(() => {
    initPwaInstallCapture();
    void ensureServiceWorkerReady();
  }, []);

  return (
    <script
      dangerouslySetInnerHTML={{ __html: EARLY_CAPTURE_SCRIPT }}
    />
  );
}
