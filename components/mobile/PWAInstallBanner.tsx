"use client";

import React, { useEffect, useState } from "react";
import { X, Download } from "lucide-react";
import { InstallSteps, asAnApp } from "@/components/push/InstallSteps";
import { isAppleMobile } from "@/lib/push/pushStatus";
import { useT } from '@/lib/i18n/client';
import { LedgerChatLogo } from '@/components/shared/LedgerChatLogo';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** What stands at the foot of a screen: the tabs, and where one writes. On a computer the tabs are a column at the side, and do not count. */
const BARS = '[data-hl-dock], .hl-composer-dock, .lg-composer-row';

export function PWAInstallBanner() {
  const t = useT();
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [show, setShow] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (asAnApp()) return;

    // Check if dismissed recently (within 7 days)
    const dismissedAt = localStorage.getItem("hl_pwa_dismissed");
    if (dismissedAt && Date.now() - parseInt(dismissedAt, 10) < 7 * 86400000) {
      return;
    }

    const isIosDevice = isAppleMobile(window.navigator.userAgent, window.navigator.maxTouchPoints || 0);
    setIsIOS(isIosDevice);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
      // Only show banner if user has an active session
      const hasSession =
        document.cookie.includes("system_handshake=") ||
        Boolean(localStorage.getItem("system_session_v2"));
      if (hasSession) {
        setShow(true);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    // On an iPhone or iPad, whoever is in, and whoever is about to sign in: the app of the Home Screen has a session of its own,
    // so it is better added before than after.
    if (isIosDevice) {
      const hasSession =
        document.cookie.includes("system_handshake=") ||
        Boolean(localStorage.getItem("system_session_v2"));
      if (hasSession || window.location.pathname.startsWith("/connect")) {
        const timer = setTimeout(() => setShow(true), 3500);
        return () => clearTimeout(timer);
      }
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  // It stands over the bar of the screen, never on it: it covered the message field and the tabs of every phone until it was closed (1 Jan 2027).
  // What stands at the foot changes as one goes from the list to a chat, so it is looked at again while the card is here. With less than 480 px of
  // height (a phone held sideways, or writing) there is no room for it and it waits.
  const [foot, setFoot] = useState<number | null>(null);
  useEffect(() => {
    if (!show) return;
    const look = () => {
      const tops = Array.from(document.querySelectorAll<HTMLElement>(BARS)).map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0 && r.width > 0 && r.left < window.innerWidth && r.right > 0 && r.top < window.innerHeight && r.top > window.innerHeight / 2).map((r) => r.top);
      setFoot(window.innerHeight < 480 || document.documentElement.classList.contains('hl-kb-open') ? null : tops.length ? Math.round(window.innerHeight - Math.min(...tops) + 8) : 0);
    };
    look();
    const again = setInterval(look, 400);
    window.addEventListener('resize', look);
    return () => { clearInterval(again); window.removeEventListener('resize', look); };
  }, [show]);

  if (!show || foot === null) return null;

  const handleInstallClick = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setShow(false);
      }
    }
  };

  const handleDismiss = () => {
    setShow(false);
    localStorage.setItem("hl_pwa_dismissed", Date.now().toString());
  };

  // Design 293 (14 Dec 2026): a light card on the norm's tokens; on iPhone, "How" opens the
  // steps (components/push/InstallSteps.tsx), because Safari has no install button a page can call.
  return (
    <>
      <div
        role="region"
        aria-label={t("Install Ledger Chat")}
        data-testid="pwa-install"
        className="ld-card"
        style={{
          position: "fixed",
          bottom: foot ? `${foot}px` : "max(16px, env(safe-area-inset-bottom, 16px))",
          left: "16px",
          right: "16px",
          maxWidth: "420px",
          margin: "0 auto",
          zIndex: 9999,
          padding: "12px 12px 12px 14px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          boxShadow: "0 12px 32px rgba(20, 25, 0, 0.16)",
          background: "var(--ld-surface)", // over a page of text: what is behind was read through it
        }}
      >
        <span aria-hidden="true" className="shrink-0 max-[399px]:hidden"><LedgerChatLogo variant="mark" size={40} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="ld-body" style={{ fontWeight: 600 }}>{t("Install Ledger Chat")}</p>
          <p className="ld-small">{isIOS ? t("On iPhone, messages and calls only ring from the Home Screen.") : t("Open it from your home screen, like an app.")}</p>
        </div>
        {isIOS ? (
          <button type="button" onClick={() => setSteps(true)} className="ld-btn ld-btn--secondary ld-btn--compact" style={{ width: "auto" }}>
            {t("How")}
          </button>
        ) : installPrompt ? (
          <button type="button" onClick={handleInstallClick} className="ld-btn ld-btn--primary" style={{ width: "auto", minHeight: 36, padding: "0 14px" }}>
            <Download size={14} strokeWidth={2.2} aria-hidden="true" />{t("Install")}
          </button>
        ) : null}
        <button type="button" onClick={handleDismiss} aria-label={t("Dismiss")} className="ld-icon-btn">
          <X size={16} strokeWidth={2.2} />
        </button>
      </div>
      <InstallSteps open={steps} onClose={() => setSteps(false)} onDone={() => { setSteps(false); handleDismiss(); }} />
    </>
  );
}

export default PWAInstallBanner;
