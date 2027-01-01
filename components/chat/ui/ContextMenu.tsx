'use client';

/**
 * components/chat/ui/ContextMenu.tsx
 *
 * A menu opened by a right click (or a long press on a touch screen) at the pointer. The app
 * blocks the browser's own context menu outside chats (components/ui/ClientFortress.tsx), so every
 * surface that needs one opens this instead.
 *
 * Closes on Escape, on a click or right click outside it, on scroll and on resize. Arrow keys move
 * between items; the first item takes focus when it opens.
 */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  icon?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
}

export interface MenuAt {
  x: number;
  y: number;
}

export function ContextMenu({ at, items, label, onClose }: { at: MenuAt; items: MenuItem[]; label: string; onClose: () => void }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: at.y, left: at.x });

  // Keep the whole menu on screen: it opens left of or above the pointer when there is no room.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = at.x + width + 8 > vw ? Math.max(8, at.x - width) : at.x;
    const top = at.y + height + 8 > vh ? Math.max(8, at.y - height) : at.y;
    setPos({ top, left });
    el.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus({ preventScroll: true });
  }, [at.x, at.y]);

  useEffect(() => {
    const close = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? []);
      if (!buttons.length) return;
      e.preventDefault();
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === 'ArrowDown' ? (i + 1) % buttons.length : (i - 1 + buttons.length) % buttons.length;
      buttons[next].focus();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [onClose]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[300]"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={ref}
        role="menu"
        aria-label={label}
        className="absolute min-w-[min(220px,calc(100vw-16px))] max-w-[300px] rounded-[20px] lg-sheet p-1.5 flex flex-col"
        style={{ top: pos.top, left: pos.left }}
        onClick={(e) => e.stopPropagation()}
      >
        {items.map((it) => (
          <button
            key={it.label}
            role="menuitem"
            type="button"
            disabled={it.disabled}
            onClick={() => {
              onClose();
              it.onSelect();
            }}
            className={`min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-[14px] text-left text-[16px] outline-none hover:bg-black/[0.05] active:bg-black/[0.08] focus-visible:bg-black/[0.06] disabled:opacity-40 ${it.danger ? 'text-[#a82e25]' : 'text-[#141900]'}`}
          >
            {it.icon ? <span className="w-5 flex justify-center shrink-0 text-[#4b4f3b]" aria-hidden="true">{it.icon}</span> : null}
            <span className="truncate">{t(it.label)}</span>
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}

/**
 * «⋯»: what can be done with a row or a screen, in one button of 44 and the menu above (1 Jan 2027). Three or four buttons side by side
 * took two lines of a phone in each member and each channel. Nothing to do, no button.
 */
export function MoreButton({ items, label, className = '', disabled }: { items: MenuItem[]; label: string; className?: string; disabled?: boolean }) {
  const [at, setAt] = useState<MenuAt | null>(null);
  if (!items.length) return null;
  return (
    <>
      <button type="button" className={`ld-icon-btn ${className}`} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={!!at} disabled={disabled}
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt({ x: r.right, y: r.bottom + 4 }); }}>
        <MoreHorizontal size={20} strokeWidth={2} aria-hidden="true" />
      </button>
      {at && <ContextMenu at={at} items={items} label={label} onClose={() => setAt(null)} />}
    </>
  );
}

/**
 * The finger is still down when the menu opens, and some browsers end that press with a click. It would land on the layer
 * behind the menu and close it at once, so the click of that same press is dropped.
 */
function dropTheReleaseClick(done: () => void) {
  const drop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
  const lifted = () => {
    window.removeEventListener('pointerup', lifted, true); window.removeEventListener('pointercancel', lifted, true);
    setTimeout(() => { window.removeEventListener('click', drop, true); done(); }, 350);
  };
  window.addEventListener('click', drop, true);
  window.addEventListener('pointerup', lifted, true); window.addEventListener('pointercancel', lifted, true);
}

/**
 * Right click and long press (touch, 500 ms without moving) both open the menu at the pointer.
 * Returns the handlers to spread on the element, and whether the last press opened the menu, so
 * the element can ignore the click that ends a long press.
 */
export function useContextMenuTrigger(open: (at: MenuAt) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  const handlers = {
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      cancel();
      fired.current = false;
      open({ x: e.clientX, y: e.clientY });
    },
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false;
      if (e.pointerType !== 'touch') return;
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => {
        fired.current = true;
        const at = start.current;
        cancel();
        if (at) {
          navigator.vibrate?.(10);
          dropTheReleaseClick(() => { fired.current = false; });
          open(at);
        }
      }, 500);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
  };

  /** True once, right after a long press opened the menu: the click that follows is not a tap. */
  const consumeLongPress = () => {
    const f = fired.current;
    fired.current = false;
    return f;
  };

  return { handlers, consumeLongPress };
}
