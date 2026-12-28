'use client';
/** With no internet: the ways left to write to somebody close. Each one only where it works. */
import React, { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { DIRECT, directHere, keepDirect, mayFetch } from '@/lib/direct/keep';

const LINK: React.CSSProperties = { fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 };

/** Whether the direct link opens now, with no network. Asked again when `offline` changes. */
export function useDirectHere(offline: boolean): boolean {
  const [here, setHere] = useState(false);
  useEffect(() => { let alive = true; if (offline) void directHere().then((v) => { if (alive) setHere(v); }); else setHere(false); return () => { alive = false; }; }, [offline]);
  return here;
}
/** Keeps the page while there is a network, when the chat has finished opening. */
export function useKeepDirect(after = 20_000): void {
  useEffect(() => { const t = setTimeout(() => { if (mayFetch()) void keepDirect(); }, after); return () => clearTimeout(t); }, [after]);
}
export function DirectWay({ offline }: { offline: boolean }) {
  const tr = useT(), here = useDirectHere(offline);
  return here ? <>{' '}<a href={DIRECT} style={LINK} data-testid="direct-way">{tr('Talk with somebody next to you')}</a></> : null;
}
