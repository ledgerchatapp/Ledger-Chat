'use client';
import { useEffect, useState, useCallback } from 'react';
import { serviceWorkerUrl } from '@/lib/pwa/sw-url';
import { previewText } from './previewText';
import { forgetThisBrowser, tellAgain } from './this-browser';
import { WAKE_BEGINS, canWake, turnOff, turnOn, wakeIsOn } from './wake/mine';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

export interface PushState {
  isSupported: boolean;
  isSubscribed: boolean;
  permission: NotificationPermission;
  isLoading: boolean;
  /** They arrive with Ledger Chat closed too (lib/push/wake). */
  whenClosed: boolean;
}

export function usePushNotifications(walletAddress?: string) {
  const [state, setState] = useState<PushState>({
    isSupported: false,
    isSubscribed: false,
    permission: 'default',
    isLoading: false,
    whenClosed: false,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const supported = 'serviceWorker' in navigator && 'PushManager' in window;
    if (!supported) return;
    setState(s => ({ ...s, isSupported: true, permission: Notification.permission }));
    checkSubscription();
  }, [walletAddress]);

  const checkSubscription = async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      if (!reg) return;
      const sub = await reg.pushManager.getSubscription();
      const closed = wakeIsOn();
      setState(s => ({ ...s, isSubscribed: !!sub || closed, whenClosed: closed }));
      if (sub && walletAddress) await tellAgain(sub, walletAddress);
    } catch {}
  };

  const subscribe = useCallback(async (): Promise<boolean> => {
    if (!walletAddress) return false;
    setState(s => ({ ...s, isLoading: true }));
    try {
      const permission = await Notification.requestPermission();
      setState(s => ({ ...s, permission }));
      if (permission !== 'granted') { setState(s => ({ ...s, isLoading: false })); return false; }

      // The account's own notices, through our server. The alerts with Ledger Chat closed go another way, and do not wait for this one.
      let ours = false;
      try {
        const reg = await navigator.serviceWorker.register(serviceWorkerUrl(), { scope: '/' });
        await navigator.serviceWorker.ready;
        const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (!vapidKey) console.warn('[push] NEXT_PUBLIC_VAPID_PUBLIC_KEY not set');
        else {
          const sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidKey)
          });
          await fetch('/api/push/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subscription: sub.toJSON(), walletAddress })
          });
          ours = true;
        }
      } catch (e) { console.error('[push] subscribe failed:', e); }

      // And with Ledger Chat closed. The chat fills in what is muted when it is left (components/push/useWake.ts).
      const whenClosed = canWake() && await turnOn(walletAddress, () => false, true).catch(() => false);
      const on = ours || whenClosed;
      setState(s => ({ ...s, isSubscribed: on, whenClosed, isLoading: false }));
      if (whenClosed) window.dispatchEvent(new Event(WAKE_BEGINS));
      return on;
    } catch (e) {
      console.error('[push] subscribe failed:', e);
      setState(s => ({ ...s, isLoading: false }));
      return false;
    }
  }, [walletAddress]);

  const unsubscribe = useCallback(async () => {
    try {
      const sub = await forgetThisBrowser();
      if (sub) await sub.unsubscribe();
      await turnOff(true);
      setState(s => ({ ...s, isSubscribed: false, whenClosed: false }));
    } catch {}
  }, []);

  // Send push when tab is hidden and a new message arrives. `content` is null unless the person
  // turned notification previews on (lib/privacy/defaults.ts pushRelayText): then the server asks the
  // worker for its own words ("New message", in the person's language) and never sees the text. Never
  // the sender's name, also with «Only the name» (design 290): that one is written by this device only.
  const notifyIfHidden = useCallback((senderAddress: string, content: string | null) => {
    // Whoever wrote has already woken every device of this person, and our server does not learn when a message comes.
    if (wakeIsOn()) return;
    if (!document.hidden || !walletAddress || senderAddress.toLowerCase() === walletAddress.toLowerCase()) return;
    const body = content ? previewText(content) : '';
    fetch('/api/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        toAddress: walletAddress,
        title: 'Ledger Chat',
        ...(body ? { body } : {}),
        url: '/chat'
      })
    }).catch(() => {});
  }, [walletAddress]);

  return { ...state, subscribe, unsubscribe, notifyIfHidden };
}
