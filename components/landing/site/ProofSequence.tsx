'use client';

/**
 * Moment 2: a private payment in four steps. When the row comes into view, the amount folds into
 * a proof, the proof travels to the network, and only a check comes back; the recipient's device
 * then shows the amount. It plays once, can be replayed, and shows its final state at once under
 * reduced motion. Transitions are opacity and transform only (site.module.css, ".played").
 */
import { words } from '@/lib/theme/colours';
import React from 'react';
import d from './deep.module.css';
import { useT } from '@/lib/i18n/client';

interface Step { title: string; text: string }

const AMOUNT = '25.00';

function Vis({ i }: { i: number }) {
  const t = useT();
  if (i === 0) {
    return (
      <svg viewBox="0 0 220 120" aria-hidden="true" className={`${d.pv} ${d.pv1}`}>
        <rect x="30" y="38" width="160" height="44" rx="8" fill={words('#fff9f2')} stroke={words('#141900')} />
        <text x="46" y="67" style={{ fontFamily: 'var(--mono)' }} fontSize="20" fill={words('#141900')}>{AMOUNT}</text>
        <rect x="112" y="50" width="1.5" height="20" fill={words('#141900')} />
        <text x="170" y="66" textAnchor="end" fontSize="11" fill={words('#626554')}>USDC</text>
      </svg>
    );
  }
  if (i === 1) {
    return (
      <svg viewBox="0 0 220 120" aria-hidden="true" className={`${d.pv} ${d.pv2}`}>
        <g className={d.fold}>
          <text x="110" y="67" textAnchor="middle" style={{ fontFamily: 'var(--mono)' }} fontSize="20" fill={words('#141900')}>{AMOUNT}</text>
        </g>
        <g className={d.lattice}>
          {Array.from({ length: 25 }, (_, k) => (
            <rect key={k} x={85 + (k % 5) * 10} y={35 + Math.floor(k / 5) * 10} width="8" height="8" rx="1" fill={words('#141900')} opacity={k % 3 === 0 ? 0.25 : k % 4 === 1 ? 0.55 : 1} />
          ))}
        </g>
      </svg>
    );
  }
  if (i === 2) {
    return (
      <svg viewBox="0 0 220 120" aria-hidden="true" className={`${d.pv} ${d.pv3}`}>
        <line x1="34" y1="60" x2="176" y2="60" stroke={words('#d3d4ce')} strokeDasharray="3 4" />
        <circle cx="182" cy="60" r="18" fill={words('#fff9f2')} stroke={words('#141900')} />
        <text x="182" y="64" textAnchor="middle" fontSize="10" style={{ fontFamily: 'var(--mono)' }} fill={words('#141900')}>Aztec</text>
        <g className={d.packet}>
          {Array.from({ length: 9 }, (_, k) => (
            <rect key={k} x={30 + (k % 3) * 7} y={50 + Math.floor(k / 3) * 7} width="5" height="5" rx="1" fill={words('#141900')} />
          ))}
        </g>
        <g className={d.check}>
          <circle cx="182" cy="26" r="9" fill={words('#6f9400')} />
          <path d="M177.5 26.2l3 3 5-5.4" fill="none" stroke={words('#fff9f2')} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 220 120" aria-hidden="true" className={`${d.pv} ${d.pv4}`}>
      <rect x="30" y="34" width="160" height="52" rx="8" fill={words('#fff9f2')} stroke={words('#d3d4ce')} />
      <text x="46" y="56" fontSize="11" fill={words('#626554')}>{t("Received, private")}</text>
      <text x="46" y="76" style={{ fontFamily: 'var(--mono)' }} fontSize="18" fill={words('#141900')}>{AMOUNT}</text>
      <path d="M166 52.5V49a5 5 0 0 1 10 0v3.5M164 52.5h14v11h-14z" fill="none" stroke={words('#141900')} strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

export function ProofSequence({ steps, label }: { steps: readonly Step[]; label: React.ReactNode }) {
  const t = useT();
  const ref = React.useRef<HTMLOListElement>(null);
  const [armed, setArmed] = React.useState(false);
  const [played, setPlayed] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setArmed(true);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') {
      setPlayed(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setPlayed(true);
          io.disconnect();
        }
      },
      { threshold: 0.45 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const replay = () => {
    setPlayed(false);
    // Two frames: the reset paints before the sequence starts again.
    requestAnimationFrame(() => requestAnimationFrame(() => setPlayed(true)));
  };

  return (
    <div>
      <div className={d.proofBar}>
        {label}
        <button type="button" className={d.replay} onClick={replay}>{t("Replay")}</button>
      </div>
      <ol ref={ref} className={`${d.proof} ${armed ? d.armed : ''} ${played ? d.played : ''}`} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {steps.map((st, i) => (
          <li key={st.title} className={d.proofStep}>
            <div className={d.proofVis}><Vis i={i} /></div>
            <h3 className={d.proofTitle}>{t(st.title)}</h3>
            <p className={d.proofText}>{t(st.text)}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
