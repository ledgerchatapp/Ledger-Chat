#!/usr/bin/env python3
"""Takes thirty controls out of the app, one at a time, and says which ones no test misses. For docs/audit/MARCADOR.md, M-14.

    python3 scripts/audit/sabotajes.py [text that the file name must contain]

Twenty routes picked by lot among those that call requireWallet (always the same twenty) answer as if somebody were signed in, and ten
controls of lib/security say yes to everything. It changes files where it runs and puts them back, so it only starts in a clean copy.
Who may read what is somebody else's is not here: that is .github/workflows/access-matrix.yml. About ten minutes.
"""
import pathlib, random, re, subprocess, sys

sh = lambda *a: subprocess.run(a, capture_output=True, text=True)
if sh('git', 'status', '--porcelain', '--untracked-files=no').stdout:
    sys.exit('There are changes here that are not committed. Use a clean copy: git worktree add ../sabotajes')

SOMEBODY = "await (async (..._a: any[]): Promise<any> => ({ walletAddress: '0x%s', userId: '0x%s', isEmailUser: false }))(" % ('1' * 40, '1' * 40)
routes = sorted(sh('git', 'grep', '-l', 'await requireWallet(', '--', 'app/api').stdout.split())
random.Random(20261228).shuffle(routes)
first = lambda says: lambda line: f'{line}\n  if (1 > 0) return {says};'
CONTROLS = {
    'requireWallet': ('  const session = await getSession(req);', lambda l: "  const said = (req as Request | undefined)?.headers?.get('x-wallet-address'); if (said) return { walletAddress: said, userId: said, isEmailUser: false };\n" + l),
    'geoPolicy': ('export function geoClosed(', first('false')),
    'readJson': ('export function isSafeJson(', first('true')),
    'safeRedirect': ('export function safeReturnPath(', first('raw ?? fallback')),
    'ssrfGuard': ('export function validateUrlForFetch(', first('{ safe: true } as any')),
    'rateLimiter': ("  const redisKey = `${opts.prefix ?? 'rl'}:${key}`;", lambda l: '  if (1 > 0) return { allowed: true, remaining: 99, limit: 99, resetAt: 0, retryAfter: 0 } as any;\n' + l),
    'escapeHtml': ('export function escapeHtml(', first("String(value ?? '')")),
    'cronAuth': ('export function isCronAuthorized(', first('true')),
    'siweNonce': ('export function consumeNonceLocally(', first('true')),
    'constant-time': ('export function constantTimeCompare(', first('true')),
}


def break_control(text, name):
    start, change = CONTROLS[name]
    hits = [l for l in text.split('\n') if l.startswith(start)]
    if len(hits) != 1:
        sys.exit(f'lib/security/{name}.ts has changed: "{start}" is there {len(hits)} times')
    return text.replace(hits[0], change(hits[0]), 1)


def failing(*args):
    out = sh('npx', 'vitest', *args, '--reporter=dot', '--retry=0')
    return sorted(set(re.findall(r'FAIL\s+(\S+\.test\.tsx?)', out.stdout + out.stderr)))


SECURITY = ('run', 'test/unit/security')
already = failing(*SECURITY)
if already:
    sys.exit(f'These fail with nothing broken, so they prove nothing: {", ".join(already)}')
work = [(f, lambda t: re.sub(r'await requireWallet\(', lambda _: SOMEBODY, t)) for f in routes[:20]]
work += [(f'lib/security/{n}.ts', lambda t, n=n: break_control(t, n)) for n in CONTROLS]
work = [w for w in work if len(sys.argv) < 2 or sys.argv[1] in w[0]]
escaped = []
for path, change in work:
    file = pathlib.Path(path)
    whole = file.read_text(encoding='utf8')
    broken = change(whole)
    assert broken != whole, path
    try:
        file.write_text(broken, encoding='utf8')
        seen = failing(*SECURITY) or failing('related', '--run', path)
    finally:
        file.write_text(whole, encoding='utf8')
    print('noticed ' if seen else 'ESCAPED ', path, ', '.join(seen[:3]), flush=True)
    if not seen:
        escaped.append(path)
print(f'\n{len(work) - len(escaped)} of {len(work)} noticed.', f'No test misses: {", ".join(escaped)}' if escaped else '')
sys.exit(bool(escaped))
