'use client';
/**
 * components/selfhost/TakeInvitation.tsx: a link of `./ledgerchat invite`, https://…/server#invite=<code>. The code travels after the #,
 * so neither the logs of the server nor the preview of the link have it. It is kept by the server in a cookie that no script reads,
 * and taken when the account opens (lib/selfhost/access.ts).
 */
import { useEffect, useState } from 'react';
import { serverWords } from '@/lib/i18n/server-words';
import { useT } from '@/lib/i18n/client';

type Step = null | 'opening' | { refused: unknown };

/** The code, once: it leaves the address bar and the history as it is read, because it is good for whoever has it. */
function codeInTheAddress(): string | null {
  const code = new URLSearchParams(window.location.hash.slice(1)).get('invite');
  if (code) window.history.replaceState(null, '', window.location.pathname);
  return code;
}

export function TakeInvitation() {
  const t = useT();
  const [step, setStep] = useState<Step>(null);
  useEffect(() => {
    const code = codeInTheAddress();
    if (!code) return;
    setStep('opening');
    void (async () => {
      const res = await fetch('/api/server/invite', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) }).catch(() => null);
      if (res?.ok) { window.location.assign('/connect'); return; }
      setStep({ refused: ((await res?.json().catch(() => null)) as { error?: unknown } | null | undefined)?.error });
    })();
  }, []);
  if (!step) return null;
  if (step === 'opening') return <p role="status" className="ld-body" style={{ marginTop: 16 }}>{t('Opening your invitation…')}</p>;
  return (
    <p role="alert" className="ld-body" style={{ marginTop: 16, color: 'var(--ld-danger)' }}>
      {serverWords(step.refused, t('The invitation could not be opened. Check your connection and open the link again.'), t)}
    </p>
  );
}
