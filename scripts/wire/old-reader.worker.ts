/** For scripts/wire/old-history.mjs: the reader as the app runs it, with something that writes down what it gives instead of the engine. */
import { wireAccount } from '@/lib/wire/account';
import { bringOld } from '@/lib/wire/import/bring';
import { openOldFiles } from '@/lib/wire/import/files';

self.onmessage = async (e: MessageEvent<{ address: string; as?: string; mark?: string; stopAfter?: number }>) => {
  const { address, as, mark = '', stopAfter = Infinity } = e.data;
  const got = { people: [] as unknown[], chats: [] as { was: string }[], messages: [] as unknown[], set: {} as Record<string, string>, mark, longest: 0, ms: 0, nothing: false, damaged: false, trouble: [] as string[] };
  let parts = 0, at = performance.now();
  const from = at;
  const said = await bringOld({
    me: wireAccount(as ?? address)!,
    call: (async (name: string, a: any) => {
      if (name === 'oldMark') return { mark, messages: 0 };
      // Each conversation goes by its old name here: the engine is the one that gives them another.
      if (name === 'chats') return got.chats.map((c) => ({ id: c.was, was: [c.was] }));
      if (name === 'set') { Object.assign(got.set, a.all); return null; }
      got.people.push(...(a.people ?? [])); got.chats.push(...(a.chats ?? [])); got.messages.push(...(a.messages ?? []));
      got.mark = a.mark;
      return { leftOut: 0, messages: got.messages.length };
    }) as never,
    open: () => openOldFiles((code, why) => got.trouble.push(`${code}: ${why}`)),
    rest: async () => { got.longest = Math.max(got.longest, Math.round(performance.now() - at)); await new Promise((r) => setTimeout(r, 0)); at = performance.now(); return ++parts < stopAfter; },
    report: (code, why) => got.trouble.push(`${code}: ${why}`),
  });
  self.postMessage({ ...got, nothing: said === null, damaged: !!said?.damaged, ms: Math.round(performance.now() - from) });
};
