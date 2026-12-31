// scripts/calls/cloud-part.ts: what a call through the server needs, for the page of group-engines.mjs with CLOUD=1. The app's
// own pieces; only the worker comes from another address, and the requests say who asks (the bench has no accounts).
import { sfuApi } from '@/lib/calls/sfu/api';
import { SfuFrames } from '@/lib/calls/sfu/frames';
import { shareOut } from '@/lib/calls/sfu/layers';
import { blankPicture, silentVoice } from '@/lib/calls/sfu/media';

const w = window as any;
w.cloudParts = async (inbox: string) => {
  const frames = await SfuFrames.start(() => new Worker('/worker.js')); if (!frames) return null;
  w.cloudAsked = [];
  return { frames, blank: blankPicture, silence: silentVoice, api: sfuApi(async (body: any) => {
    const from = performance.now(); const r = await fetch('/api/calls/sfu', { method: 'POST', headers: { 'content-type': 'application/json', 'x-person': inbox }, body: JSON.stringify(body) });
    const out = { status: r.status, body: await r.json().catch(() => null) }; w.cloudAsked.push(`${(from / 1000).toFixed(1)} s ${body.op}${body.tracks ? ` ${body.tracks.length}` : ''} ${r.status} ${Math.round(performance.now() - from)} ms${out.body?.error ? ` ${out.body.error}` : ''}${out.body?.tracks?.some((t: any) => t.error) ? ` (${out.body.tracks.map((t: any) => t.error ?? 'ok').join()})` : ''}`); return out;
  }) };
};
w.shareOut = shareOut;
