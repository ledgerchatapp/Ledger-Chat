// @vitest-environment node
/** selfhost/machine.sh, on a machine that is a folder: what it installs, what it writes, and that it leaves nobody outside. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dirs: string[] = []; afterAll(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
function machine(o: { memory?: number; swap?: number; free?: number; docker?: boolean; key?: string; ssh?: number } = {}) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'machine-')); dirs.push(at); const bin = path.join(at, 'bin'), of = (f: string) => path.join(at, f);
  for (const d of ['bin', 'proc', 'etc/apt/apt.conf.d', 'etc/sysctl.d', 'etc/ssh/sshd_config.d', 'root/.ssh']) fs.mkdirSync(of(d), { recursive: true });
  const meminfo = (swap: number) => fs.writeFileSync(of('proc/meminfo'), `MemTotal: ${(o.memory ?? 7_900) * 1024} kB\nSwapTotal: ${swap * 1024} kB\n`); meminfo(o.swap ?? 0); fs.writeFileSync(of('etc/fstab'), 'UUID=x / ext4 defaults 0 1\n'); if (o.key) fs.writeFileSync(of('root/.ssh/authorized_keys'), o.key);
  const put = (name: string, body: string) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\necho "${name} $*" >> "${at}/log"\n${body}\n`, { mode: 0o755 });
  put('apt-get', `case "$*" in *docker.io*) touch "${at}/docker" ;; esac`); if (o.docker) fs.writeFileSync(of('docker'), '');
  put('docker', `[ -f "${at}/docker" ]`); put('systemctl', ''); put('fallocate', 'for f; do :; done; echo swap > "$f"'); put('mkswap', ''); put('swapon', ''); put('sysctl', ''); put('df', `echo header; echo "/dev/x 1 1 ${o.free ?? 90_000} 1% /"`); put('sshd', `exit ${o.ssh ?? 0}`);
  return { at, meminfo, read: (f: string) => { try { return fs.readFileSync(of(f), 'utf8'); } catch { return null; } },
    run: (lang = 'en') => { fs.rmSync(of('log'), { force: true }); const r = spawnSync('bash', ['selfhost/machine.sh'], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, MACHINE_ROOT: at, LEDGERCHAT_LANG: lang, SUDO_USER: '' }, encoding: 'utf8' }); return { code: r.status, said: r.stdout + r.stderr, did: fs.existsSync(of('log')) ? fs.readFileSync(of('log'), 'utf8') : '' }; } };
}
const KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5 me@here\n', SSH = 'etc/ssh/sshd_config.d/00-ledgerchat.conf';

describe('a machine of 8 GB that has just been rented', () => {
  it('gets Docker from its own system and memory to build with; and again changes nothing', () => {
    const m = machine(), r = m.run(); expect(r.code, r.said).toBe(0); expect(r.did).toMatch(/apt-get install .*docker\.io docker-compose-v2 docker-buildx/); expect(r.did).toMatch(/fallocate -l 8100M/); expect(m.read('swapfile')).toBeTruthy(); expect(fs.statSync(path.join(m.at, 'swapfile')).mode & 0o77).toBe(0);
    expect(m.read('etc/fstab')).toBe('UUID=x / ext4 defaults 0 1\n/swapfile none swap sw 0 0\n'); expect(m.read('etc/apt/apt.conf.d/20auto-upgrades')).toContain('Unattended-Upgrade "1"');
    m.meminfo(8_100); const again = m.run(); expect(again.code).toBe(0); expect(again.did).not.toMatch(/fallocate|docker\.io/); expect(m.read('etc/fstab')!.match(/swapfile/g)).toHaveLength(1);
  });
  it('with no key in it the way in with a password stays, and it is said; with one it closes', () => {
    const m = machine(), r = m.run('es'); expect(r.said).toContain('MIRA: en esta máquina aún se entra con contraseña'); expect(m.read(SSH)).toBeNull();
    const k = machine({ key: `# mine\n${KEY}` }), s = k.run(); expect(s.said).toContain('only with your key'); expect(k.read(SSH)).toContain('PasswordAuthentication no'); expect(s.did.indexOf('sshd -t')).toBeLessThan(s.did.indexOf('systemctl reload ssh'));
    for (const key of ['# ssh-ed25519 AAAA of before\n', '\n']) expect(machine({ key }).run().said, JSON.stringify(key)).toContain('LOOK: people can still come into');
  });
  it('if what it wrote for the way in is not right, it takes it away and reloads nothing', () => {
    const m = machine({ key: KEY, ssh: 1 }), r = m.run(); expect(r.code).toBe(0); expect(m.read(SSH)).toBeNull(); expect(r.did).not.toContain('reload'); expect(r.said).toContain('It is as it was');
  });
  it('another Docker stays, a disk with no room is not filled, and a large machine is left alone', () => {
    expect(machine({ docker: true }).run().did).not.toContain('docker.io'); const small = machine({ free: 30_000 }), r = small.run(); expect(r.code).toBe(0); expect(r.said).toContain('no room'); expect(small.read('swapfile')).toBeNull();
    const large = machine({ memory: 16_000 }); expect(large.run().did).not.toContain('fallocate');
  });
});
