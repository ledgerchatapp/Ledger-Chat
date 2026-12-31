'use client';
/**
 * What somebody agrees to when they go on. On a server that is not ledgerchat.org (lib/site/self-host.ts) nobody agrees to the terms of
 * ledgerchat.org: they are of another service, with another provider. There it says where to read who runs this one.
 */
import React from 'react';
import Link from 'next/link';
import { useT } from '@/lib/i18n/client';
import { selfHost } from '@/lib/site/self-host';

export function AgreeLine({ className }: { className?: string }) {
  const t = useT();
  if (selfHost()) return <p className={className}>{t('By continuing you confirm you are at least 16 years old. Who runs this server and what it can see: {0}.', { 0: <Link href="/server">{t('This server')}</Link> })}</p>;
  return <p className={className}>{t('By continuing you confirm you are at least 16 years old and agree to the{value}{0}, the {1} and the{value2}{2}.', { value: ' ', 0: <Link href="/docs/terms">{t('Terms of Service')}</Link>, 1: <Link href="/docs/community-guidelines">{t('Community Guidelines')}</Link>, value2: ' ', 2: <Link href="/docs/privacy">{t('Privacy Policy')}</Link> })}</p>;
}
