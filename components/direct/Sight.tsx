'use client';
/**
 * The camera that looks for the other device's code, and the code this one shows. The camera is read here and not by the scanner of
 * the chat (components/terminal/QrScanner.tsx): that one takes the whole screen and stops at the first code, and here both devices show
 * and look at once. Nothing is recorded: each picture is read and forgotten.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { useT } from '@/lib/i18n/client';

const EVERY_MS = 120, LONGEST_SIDE = 1024;

/** Calls `onRead` with what each code says, for as long as there is a camera. */
export function Sight({ camera, mirrored, onRead }: { camera: MediaStream | null; mirrored: boolean; onRead: (text: string) => void }) {
  const tr = useT(), video = useRef<HTMLVideoElement>(null), latest = useRef(onRead);
  latest.current = onRead;
  useEffect(() => {
    const v = video.current;
    if (!v || !camera) return;
    v.srcObject = camera;
    void v.play().catch(() => undefined);
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    let gone = false, timer: ReturnType<typeof setTimeout>;
    const look = () => {
      if (gone) return;
      if (ctx && v.readyState >= 2 && v.videoWidth) {
        const k = Math.min(1, LONGEST_SIDE / Math.max(v.videoWidth, v.videoHeight));
        canvas.width = Math.round(v.videoWidth * k); canvas.height = Math.round(v.videoHeight * k);
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const got = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
        if (got?.data) latest.current(got.data);
      }
      timer = setTimeout(look, EVERY_MS);
    };
    look();
    return () => { gone = true; clearTimeout(timer); v.srcObject = null; };
  }, [camera]);
  return <video ref={video} muted playsInline autoPlay aria-label={tr('What the camera sees')} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 'var(--ld-radius-card)', background: 'var(--ld-subtle)', transform: mirrored ? 'scaleX(-1)' : undefined, display: 'block' }} />;
}

/** Black on white in both themes, with its margin: a code that has to be read by the worst camera is not decorated. */
export function Shown({ code }: { code: string }) {
  const tr = useT();
  const { d, n } = useMemo(() => {
    const m = QRCode.create(code, { errorCorrectionLevel: 'M' }).modules;
    let path = '';
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { d: path, n: m.size + 8 };
  }, [code]);
  return (
    <svg viewBox={`0 0 ${n} ${n}`} role="img" aria-label={tr('The code of this device')} data-testid="direct-code" data-code={code} shapeRendering="crispEdges" style={{ width: '100%', maxWidth: 340, display: 'block', margin: '0 auto', borderRadius: 'var(--ld-radius-note)' }}>
      <rect width={n} height={n} fill="white" />
      <path d={d} fill="black" />
    </svg>
  );
}
