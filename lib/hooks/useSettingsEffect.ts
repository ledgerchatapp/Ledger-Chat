"use client";

/**
 * useSettingsEffect — The Settings Enforcement Engine
 *
 * This hook is the single source of truth for APPLYING settings to the UI.
 * It subscribes to the pxeEngine and enforces every setting as a real side effect.
 * Mount it once in the root chat component.
 */

import { ground } from '@/lib/theme/colours';
import { LAST_SEEN_CHANGED_EVENT } from '@/lib/chat/presencePolicy';
import { useEffect, useRef } from 'react';
import { LedgerProtocolSettings } from '@/lib/wallet/SettingsEnginePXE';
import { chatTextPx } from '@/lib/chat/textSize';
import { resolveChatFont } from '@/lib/chat/fonts';
import { chatSound, setChatSounds } from '@/lib/utils/sounds';

// The only settings the server needs (see app/api/user/settings/apply). The
// rest stay in the encrypted settings sync and never leave as plain values.
const SERVER_SETTING_KEYS = new Set<string>([
  'privacy_last_seen', 'privacy_profile_photo', 'privacy_bio', 'privacy_group_invites',
  'show_read_receipts', 'currency', 'stealthy_mode',
]);

export function useSettingsEffect(
  settings: LedgerProtocolSettings | null,
  containerRef?: React.RefObject<HTMLDivElement>
) {
  const prevSettings = useRef<LedgerProtocolSettings | null>(null);

  useEffect(() => {
    if (!settings) return;
    const s = settings as any;
    (window as any).__ledger_burn_on_read = s.burn_on_read;
    (window as any).__ledger_burn_on_read_seconds = s.burn_on_read_seconds || 10;
    (window as any).__ledger_bubble_style = s.bubble_style || 'default';
    (window as any).__ledger_tone_translator = s.tone_translator;
    setChatSounds({ messages: s.notification_sound !== false, keys: !!s.mechanical_keyboard });
  }, [settings]);

  // Keyboard sound is played by each message box in its own onKeyDown (keySound). A second,
  // page-wide listener here made every key click twice.

  useEffect(() => {
    if (!settings) return;
    const prev = prevSettings.current;

    // ─────────────────────────────────────────────────────────────
    // CHAT BACKGROUND
    // ─────────────────────────────────────────────────────────────
    if (!prev || prev.chat_background !== settings.chat_background) {
      const backgrounds: Record<string, string> = {
        default:      ground('#fff9f2'),
        amoled:       '#141900',
        holographic:  'linear-gradient(135deg, #b6b8b0 0%, #141900 100%)',
        matrix:       '#141900',
        gradient:     'linear-gradient(180deg, #f9f3ea 0%, #faffe6 100%)',
      };
      const bg = backgrounds[settings.chat_background] || ground('#fff9f2');
      document.documentElement.style.setProperty('--ledger-chat-bg', bg);
    }

    // ─────────────────────────────────────────────────────────────
    // FONT SIZE
    // ─────────────────────────────────────────────────────────────
    // One scale (0..4) drives the settings preview and the chat (lib/chat/textSize.ts).
    if (!prev || prev.text_size !== settings.text_size) {
      const px = `${chatTextPx(settings.text_size)}px`;
      document.documentElement.style.setProperty('--ledger-chat-font-size', px);
      document.documentElement.style.setProperty('--ledger-text-size', px);
    }

    // ─────────────────────────────────────────────────────────────
    // FONT FAMILY (lib/chat/fonts.ts)
    // ─────────────────────────────────────────────────────────────
    if (!prev || prev.font_family !== settings.font_family) {
      const font = resolveChatFont(settings.font_family);
      document.documentElement.style.setProperty('--ledger-chat-font-family', font.stack);
      document.documentElement.style.setProperty('--ledger-chat-letter-spacing', font.letterSpacing ?? 'normal');
    }

    // ─────────────────────────────────────────────────────────────
    // UI DENSITY
    // ─────────────────────────────────────────────────────────────
    if (!prev || prev.ui_density !== settings.ui_density) {
      const densityMap: Record<string, string> = {
        relaxed: '20px',
        compact:  '10px',
        dense:    '6px',
      };
      document.documentElement.style.setProperty(
        '--ledger-message-padding',
        densityMap[settings.ui_density] || '14px'
      );
    }

    // LANGUAGE: <html lang> is set by the root layout from the locale the page is rendered in
    // (app/layout.tsx). It used to be overwritten here with the setting, whose default was 'en',
    // so a screen reader read a Spanish chat with English pronunciation (6 Dec 2026).

    // ─────────────────────────────────────────────────────────────
    // NOTIFICATION SOUND — play toggle-on sound on change
    // ─────────────────────────────────────────────────────────────
    if (prev && prev.notification_sound !== settings.notification_sound) {
      if (settings.notification_sound) {
        // What it will sound like. It asked for /sounds/toggle_on.mp3, which does not exist.
        chatSound('received');
      }
    }

    // ─────────────────────────────────────────────────────────────
    // WATERMARK — set CSS variable for overlay visibility
    // ─────────────────────────────────────────────────────────────
    if (!prev || prev.watermark_enabled !== settings.watermark_enabled) {
      document.documentElement.style.setProperty(
        '--ledger-watermark-opacity',
        settings.watermark_enabled ? '0.04' : '0'
      );
    }

    // ─────────────────────────────────────────────────────────────
    // WEBRTC IP MASKING — store in window for WebRTC layer to read
    // ─────────────────────────────────────────────────────────────
    if (!prev || prev.webrtc_ip_masking !== settings.webrtc_ip_masking) {
      (window as any).__ledger_webrtc_ip_masking = settings.webrtc_ip_masking;
      localStorage.setItem('ledger_webrtc_ip_masking', String(settings.webrtc_ip_masking));
    }

    // ─────────────────────────────────────────────────────────────
    // AUTO-DELETE TIMER — store for message pruning logic
    // ─────────────────────────────────────────────────────────────
    if (!prev || prev.auto_delete_timer !== settings.auto_delete_timer) {
      localStorage.setItem('ledger_auto_delete', settings.auto_delete_timer || 'off');
    }

    // ─────────────────────────────────────────────────────────────
    // BURN ON READ — set global flag
    // ─────────────────────────────────────────────────────────────
    if (!prev || prev.burn_on_read !== settings.burn_on_read) {
      localStorage.setItem('ledger_burn_on_read', String(settings.burn_on_read));
      localStorage.setItem('ledger_burn_seconds', String(settings.burn_on_read_seconds || 10));
    }

    // ─────────────────────────────────────────────────────────────
    // PRIVACY — last seen, profile photo, bio
    // ─────────────────────────────────────────────────────────────
    if (!prev || prev.privacy_last_seen !== settings.privacy_last_seen) {
      const before = localStorage.getItem('ledger_privacy_last_seen');
      localStorage.setItem('ledger_privacy_last_seen', settings.privacy_last_seen);
      // Heard by hooks/useLedgerChatPresence.ts: Nobody counts now, not at the next beat.
      if (before !== settings.privacy_last_seen) window.dispatchEvent(new Event(LAST_SEEN_CHANGED_EVENT));
    }

    // ─────────────────────────────────────────────────────────────
    // READ RECEIPTS — store for message engine
    // ─────────────────────────────────────────────────────────────
    if (!prev || prev.show_read_receipts !== settings.show_read_receipts) {
      localStorage.setItem('ledger_show_read_receipts', String(settings.show_read_receipts));
      (window as any).__ledger_read_receipts = settings.show_read_receipts;
    }

    // ─────────────────────────────────────────────────────────────
    // HAPTICS INTENSITY — store for mobile vibration
    // ─────────────────────────────────────────────────────────────
    if (!prev || prev.haptics_intensity !== settings.haptics_intensity) {
      localStorage.setItem('ledger_haptics', String(settings.haptics_intensity));
    }

    // ─────────────────────────────────────────────────────────────
    // PERSIST to server silently on ANY change
    // ─────────────────────────────────────────────────────────────
    if (prev) {
      // Find keys that changed
      const changedKeys = Object.keys(settings).filter(
        (k) => (settings as any)[k] !== (prev as any)[k]
      ) as (keyof LedgerProtocolSettings)[];

      changedKeys.filter(k => SERVER_SETTING_KEYS.has(k as string)).forEach((key) => {
        fetch('/api/user/settings/apply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ key, value: settings[key] }),
        }).catch(() => {});
      });
    }

    prevSettings.current = settings;
  }, [settings]);
}

/**
 * Returns the CSS style object for the chat background from settings.
 */
export function getChatBgStyle(settings: LedgerProtocolSettings | null): React.CSSProperties {
  const backgrounds: Record<string, React.CSSProperties> = {
    default:     { background: '#FFF9F2' },
    amoled:      { background: '#141900' },
    holographic: { background: 'linear-gradient(135deg, #b6b8b0 0%, #141900 100%)' },
    matrix:      { background: '#141900' },
    gradient:    { background: 'linear-gradient(180deg, #f9f3ea 0%, #faffe6 100%)' },
  };
  return backgrounds[settings?.chat_background || 'default'] || { background: '#FFF9F2' };
}
