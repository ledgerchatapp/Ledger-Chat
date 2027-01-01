// `ledgerchat-agent works`: this program with the works in the cloud and nothing else. No folders, no Claude Code: what an always-on
// machine or container runs (docker/Dockerfile). Words that are not about a work get one answer, and are not kept as tasks.
import { notice } from '../notices.js';
import { lock } from '../guard.js';

export class WorksOnly {
  #stopped = false;
  #told = -Infinity;
  constructor({ bridge, works, home, language = 'en', now = () => Date.now(), log = () => {} }) { Object.assign(this, { bridge, works, home, lang: language, now, log }); }

  async #say(text) { await this.bridge.notify({ text }).catch((e) => this.log(`ledgerchat-agent: could not send (${e?.message ?? e})`)); }

  async #heard(raw) {
    const text = raw.trim();
    const [, name = '', code = ''] = text.match(/^\/(\w+)\s*(\S*)$/) ?? [];
    switch (name.toLowerCase()) {
      case 'stop': if (!code || !this.works.stop(code)) await this.#say(notice(this.lang, 'staleStop')); return;
      case 'more': if (!code || !this.works.more(code)) await this.#say(notice(this.lang, 'staleMore')); return;
      case 'lock': lock(this.home); this.works.stopAll(); await this.#say(notice(this.lang, 'locked')); return;
      case 'status': await this.#say(notice(this.lang, 'worksStatus', this.works.live)); return;
      default:
        if (this.now() - this.#told < 60_000) return;
        this.#told = this.now();
        await this.#say(notice(this.lang, 'worksOnly'));
    }
  }

  async loop() {
    while (!this.#stopped) {
      const { messages } = await this.bridge.nextMessages({ waitSeconds: 600, includeCommands: true });
      for (const m of messages) if (!this.#stopped) await this.#heard(m.text);
    }
  }

  stop() { this.#stopped = true; }
}
