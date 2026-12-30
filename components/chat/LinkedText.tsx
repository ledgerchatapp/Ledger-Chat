'use client';
/** The words of a message, with the addresses in them ready to be opened (lib/chat/linkify.ts). */
import React, { useMemo } from 'react';
import { linkify } from '@/lib/chat/linkify';
import { PRIMARY_DOMAIN } from '@/lib/auth/site-domains';

const ours = () => [PRIMARY_DOMAIN, `www.${PRIMARY_DOMAIN}`, ...(typeof window === 'undefined' ? [] : [window.location.host.toLowerCase()])];

export function LinkedText({ children }: { children: string }) {
  const pieces = useMemo(() => linkify(children, ours()), [children]);
  return (
    <>
      {pieces.map((p, i) => (p.href ? (
        <a
          key={i}
          href={p.href}
          // The site that is opened learns nothing of where it was opened from. Ours opens here, and in the installed app stays inside.
          {...(p.ours ? {} : { target: '_blank', rel: 'noopener noreferrer nofollow' })}
          className="underline underline-offset-2 decoration-1 [overflow-wrap:anywhere]"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          {p.text}
        </a>
      ) : <React.Fragment key={i}>{p.text}</React.Fragment>))}
    </>
  );
}
