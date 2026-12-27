'use client';
import { useEffect, useState } from 'react';

/** A drawn screen of a computer, with small text: what a shared screen has to keep readable. */
export function useDrawnScreen(on: boolean): MediaStream | null {
  const [stream, setStream] = useState<MediaStream | null>(null);
  useEffect(() => {
    if (!on) return;
    const c = document.createElement('canvas');
    c.width = 1920; c.height = 1080;
    const g = c.getContext('2d');
    if (!g) return;
    const draw = () => {
      g.fillStyle = 'white'; g.fillRect(0, 0, 1920, 1080);
      g.fillStyle = 'gainsboro'; g.fillRect(0, 0, 1920, 56); g.fillRect(0, 56, 380, 1024);
      g.fillStyle = 'black'; g.font = '26px sans-serif'; g.fillText('Presupuesto de la cena.ods', 32, 38);
      g.font = '24px monospace';
      for (let i = 0; i < 24; i++) g.fillText(`${String(i + 1).padStart(2, '0')}   Concepto ${i + 1}`.padEnd(40) + `${(i * 7 + 12) % 90},50`, 420, 110 + i * 40);
    };
    draw();
    const st = c.captureStream(2);
    const t = setInterval(draw, 500);
    setStream(st);
    return () => { clearInterval(t); for (const x of st.getTracks()) x.stop(); };
  }, [on]);
  return stream;
}
