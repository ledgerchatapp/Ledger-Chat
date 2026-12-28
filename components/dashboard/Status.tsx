'use client';

/**
 * components/dashboard/Status.tsx — the live status board, the last part of the header card (fifth
 * version, 28 Dec 2026). One tile per thing that can be up or down for this account right now:
 * Ledger Chat itself, the account, the private wallet, the Aztec node, the private notes, Fee Juice
 * and this device. Each says its state in a word, with a sign beside it, and how old the reading is.
 * The tiles come from lib/dashboard/status.ts; nothing here reads anything.
 */
import React from 'react';
import s from './dashboard.module.css';
import { useT } from '@/lib/i18n/client';
import { boardSummary, phraseText, type Tile } from '@/lib/dashboard/status';

export function StatusBoard({ tiles, onRefresh }: { tiles: Tile[]; onRefresh?: () => void }) {
  const t = useT();
  const say = (p: Parameters<typeof phraseText>[1]) => phraseText(t, p);
  const sum = boardSummary(tiles);
  return (
    <section className={s.board} aria-labelledby="dash-live">
      <div className={s.boardHead}>
        <h2 id="dash-live" className={s.boardTitle}>
          <span className={s.liveChip}>{t('Live updates')}</span>
          {t('Status right now')}
        </h2>
        <p className={s.boardSum} role="status" aria-live="polite">
          {t(sum.key, sum.vars)}
        </p>
        {onRefresh ? (
          <button type="button" className={s.textBtn} onClick={onRefresh}>
            {t('Read everything now')}
          </button>
        ) : null}
      </div>
      <ul className={s.tiles}>
        {tiles.map((x) => (
          <li key={x.id} className={s.tile} data-tone={x.tone} data-tile={x.id}>
            <span className={s.tileLabel}>{t(x.label)}</span>
            <span className={s.tileState}>
              <span className={s.sign} aria-hidden="true" />
              {say(x.state)}
            </span>
            {x.detail?.length ? <span className={s.tileDetail}>{x.detail.map(say).join(', ')}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
