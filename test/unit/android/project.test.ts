/**
 * The Android app (android/README.md): what the committed project declares, and the file that ties it to the site.
 * The project is generated (scripts/android/generate.mjs), so these rules must survive the next generation.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { GET } from '@/app/.well-known/assetlinks.json/route';
import { ANDROID_PACKAGE, assetLinks, certFingerprints } from '@/lib/android/asset-links';
import { isPublicPath } from '@/middleware';

const read = (p: string) => readFileSync(p, 'utf8');
const twa = JSON.parse(read('android/twa-manifest.json'));
const manifest = read('android/app/src/main/AndroidManifest.xml');
const gradle = read('android/app/build.gradle');
const A = Array.from({ length: 32 }, () => 'AB').join(':');
const B = Array.from({ length: 32 }, () => '0C').join(':');

describe('the project matches its configuration', () => {
  it('is this app, at this version, for the Android level Google Play asks for', () => {
    expect(twa.packageId).toBe(ANDROID_PACKAGE);
    expect(gradle).toContain(`applicationId "${ANDROID_PACKAGE}"`);
    expect(gradle).toContain(`versionCode ${twa.appVersionCode}\n`);
    expect(gradle).toContain(`versionName "${twa.appVersion}"`);
    expect(twa.appVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(gradle).toMatch(/targetSdkVersion 36\b/);
    expect(gradle).toContain(`hostName: '${twa.host}'`);
    expect(gradle).toContain(`launchUrl: '${twa.startUrl}'`);
  });
  it('opens in the browser engine, never in a WebView: passkeys and the message store need it', () => {
    expect(twa.fallbackType).toBe('customtabs');
    expect(gradle).toContain("fallbackType: 'customtabs'");
  });
  it('asks for notifications, for calls over the lock and for Bluetooth, nothing else, and keeps its data on the phone', () => {
    const asked = [...manifest.matchAll(/<uses-permission[^>]*?android:name="android\.permission\.([A-Z_]+)"([^>]*)>/g)].map((m) => [m[1], /maxSdkVersion="(\d+)"/.exec(m[2])?.[1] ?? '']);
    expect(Object.fromEntries(asked)).toEqual({
      POST_NOTIFICATIONS: '',
      USE_FULL_SCREEN_INTENT: '', // a call over the locked screen (scripts/android/java/call)
      BLUETOOTH_SCAN: '', BLUETOOTH_ADVERTISE: '', BLUETOOTH_CONNECT: '', FOREGROUND_SERVICE: '', FOREGROUND_SERVICE_CONNECTED_DEVICE: '',
      // Up to Android 11 Bluetooth asks for these; after it, never.
      BLUETOOTH: '30', BLUETOOTH_ADMIN: '30', ACCESS_FINE_LOCATION: '30', ACCESS_COARSE_LOCATION: '30',
    });
    // It says to Android that it does not look for where the person is, and asks for nothing by itself: the person turns it on.
    expect(manifest).toMatch(/BLUETOOTH_SCAN"[^>]*usesPermissionFlags="neverForLocation"/);
    expect(manifest).toContain('android:allowBackup="false"');
    expect(manifest).not.toMatch(/usesCleartextTraffic="true"|debuggable="true"/);
  });
  it('nothing of it goes to a cloud copy, nor to another phone: from Android 12 those are two rules', () => {
    expect(manifest).toContain('android:fullBackupContent="false"');
    expect(manifest).toContain('android:dataExtractionRules="@xml/data_extraction_rules"');
    const rules = read('android/app/src/main/res/xml/data_extraction_rules.xml');
    for (const way of ['cloud-backup', 'device-transfer']) {
      const inside = rules.slice(rules.indexOf(`<${way}>`), rules.indexOf(`</${way}>`));
      expect([...inside.matchAll(/<exclude domain="(\w+)" path="\." \/>/g)].map((m) => m[1]), way).toEqual(['root', 'file', 'database', 'sharedpref', 'external']);
      expect(inside).not.toContain('<include');
    }
  });
  it('has an icon for the phones that paint them in their own colours', () => {
    expect(read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml')).toMatch(/<monochrome>\s*<inset android:drawable="@drawable\/ic_monochrome" android:inset="23dp" \/>/);
    expect(readFileSync('android/app/src/main/res/drawable-nodpi/ic_monochrome.png').equals(readFileSync('android/branding/monochrome-512.png'))).toBe(true);
  });
  it('nearby messages: the source is the one that was tested, and nobody outside can reach the service', () => {
    const near = readdirSync('scripts/android/java/near');
    expect(near.length).toBeGreaterThan(6);
    for (const f of near) expect(read(`android/app/src/${f.endsWith('Test.java') ? 'test' : 'main'}/java/org/ledgerchat/app/near/${f}`), f).toBe(read(`scripts/android/java/near/${f}`));
    expect(manifest).toMatch(/<service[^>]*near\.NearService"[^>]*android:exported="false"[^>]*connectedDevice/);
    // Its words, in each language the app speaks, with the same names.
    const names = (l: string) => [...read(`android/app/src/main/res/values${l}/near.xml`).matchAll(/<(?:string|plurals) name="([^"]+)"/g)].map((m) => m[1]).sort();
    for (const l of ['-es', '-de', '-ru', '-zh']) expect(names(l), l).toEqual(names(''));
  });
  it('a call that arrives with the app closed: the source is the one that was tested, and only this app opens its screen', () => {
    const call = readdirSync('scripts/android/java/call');
    expect(call.sort()).toEqual(['CallActivity.java', 'Ring.java', 'RingTest.java']);
    for (const f of call) expect(read(`android/app/src/${f.endsWith('Test.java') ? 'test' : 'main'}/java/org/ledgerchat/app/call/${f}`), f).toBe(read(`scripts/android/java/call/${f}`));
    expect(manifest).toMatch(/<activity android:name="\.call\.CallActivity" android:exported="false" android:showWhenLocked="true" android:turnScreenOn="true"/);
    const service = read('android/app/src/main/java/org/ledgerchat/app/DelegationService.java');
    // Whatever is not a call, and a call that could not be drawn as one, is drawn as always.
    expect(service).toContain('return Ring.draw(this, platformTag, platformId, notification) || super.onNotifyNotificationWithChannel(platformTag, platformId, notification, channelName);');
    expect(service).toMatch(/Ring\.over\(platformTag\);\s+super\.onCancelNotification\(platformTag, platformId\);/);
    // It knows a call by the tag and the two buttons of the worker, in that order.
    const ring = read('scripts/android/java/call/Ring.java'), worker = read('public/wake-sw.js');
    const tag = /TAG = "([^"]+)"/.exec(ring)![1];
    expect(worker).toContain(`CALL = '${tag}'`);
    expect(worker).toMatch(/actions: \[\{ action: 'answer'[^\]]*\}, \{ action: 'decline'/);
    expect(Number(/LONGEST_MS = ([\d_]+)/.exec(ring)![1].replace(/_/g, ''))).toBeGreaterThan(Number(/RINGS_MS = ([\d_]+)/.exec(worker)![1].replace(/_/g, '')));
    const names = (l: string) => [...read(`android/app/src/main/res/values${l}/call.xml`).matchAll(/<string name="([^"]+)"/g)].map((m) => m[1]).sort();
    for (const l of ['-es', '-de', '-ru', '-zh']) expect(names(l), l).toEqual(names(''));
  });
  it('only links to the app itself open in it', () => {
    expect([...manifest.matchAll(/android:pathPrefix="([^"]+)"/g)].map((m) => m[1])).toEqual(['/chat', '/join', '/u', '/communities']);
    expect(new Set(manifest.match(/android:scheme="[^"]+"/g))).toEqual(new Set(['android:scheme="https"']));
  });
  it('says that it is of the whole site, for its notifications to be the app\'s, and no link comes to it because of that', () => {
    const views = [...manifest.matchAll(/<intent-filter[^>]*>([\s\S]*?)<\/intent-filter>/g)].map((m) => m[1]).filter((f) => f.includes('android.intent.action.VIEW'));
    expect(views).toHaveLength(2);
    const [site, links] = views;
    expect(site).toContain('android:host="@string/hostName"');
    // Without DEFAULT Android opens nothing with it, and without BROWSABLE no page reaches it.
    expect(site).not.toMatch(/<category|android:path/);
    expect(links).toContain('android:pathPrefix="/chat"');
  });
  it('takes photos, videos and files from other apps, one or several', () => {
    const send = [...manifest.matchAll(/<intent-filter[^>]*>([\s\S]*?)<\/intent-filter>/g)].map((m) => m[1]).find((f) => f.includes('intent.action.SEND"'))!;
    expect(send).toContain('android.intent.action.SEND_MULTIPLE');
    expect([...send.matchAll(/mimeType="([^"]+)"/g)].map((m) => m[1])).toEqual(expect.arrayContaining(['text/plain', 'image/*', 'video/*', 'audio/*', 'application/*']));
  });
  it('opens with the colour of the page and no picture: the first thing seen is the sign-in', () => {
    const splashes = execFileSync('git', ['ls-files', 'android/app/src/main/res'], { encoding: 'utf8' }).split('\n').filter((f) => f.endsWith('/splash.png'));
    expect(splashes.length).toBeGreaterThan(3);
    for (const f of splashes) {
      const png = readFileSync(f);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], f).toEqual([1, 1]);
    }
    expect(manifest).toContain('android.support.customtabs.trusted.SPLASH_IMAGE_DRAWABLE');
  });
  it('checks every address another app passes, and says it is version 1.0', () => {
    const src = 'android/app/src/main/java/org/ledgerchat/app/';
    expect(read(`${src}LauncherActivity.java`)).toContain('LaunchUrls.safe(');
    expect(read(`${src}LaunchUrls.java`)).toBe(read('scripts/android/java/LaunchUrls.java'));
    expect(read('android/app/src/test/java/org/ledgerchat/app/LaunchUrlsTest.java')).toBe(read('scripts/android/java/LaunchUrlsTest.java'));
    expect(new URL(twa.startUrl, 'https://ledgerchat.org').searchParams.get('source')).toBe('twa-near'); // from 1.1.0: this app has nearby messages (lib/edition/play.ts, appHasNear)
    expect(twa.shareTarget.action).toContain('source=twa');
  });
  it('says nothing about money, and nothing of the machine that wrote it', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'android'], { encoding: 'utf8' }).split('\n').filter((f) => /\.(xml|json|gradle|properties|java)$/.test(f) && existsSync(f));
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) expect(read(f), f).not.toMatch(/\b(payments?|crypto|cusdc|finance)\b|127\.0\.0\.1/i);
  });
  it('never carries a signing key', () => {
    const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8', maxBuffer: 64 << 20 });
    expect(tracked).not.toMatch(/\.(keystore|jks|p12|aab|apk)$/m);
    expect(read('.gitignore')).toMatch(/^\*\.keystore$/m);
  });
});

describe('/.well-known/assetlinks.json', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('names no app until the certificate is set', () => {
    expect(assetLinks(undefined)).toEqual([]);
    expect(assetLinks('')).toEqual([]);
  });
  it('one malformed value names nobody', () => {
    for (const bad of ['x', A.slice(0, -1), `${A}:AB`, A.replaceAll(':', ''), `${A},nope`]) expect(certFingerprints(bad), bad).toEqual([]);
  });
  it('names the app and its certificates: to open the links of the site, and to talk with the page', () => {
    expect(assetLinks(` ${A.toLowerCase()} , ${B}, ${A}`)).toEqual([{
      relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.use_as_origin'],
      target: { namespace: 'android_app', package_name: 'org.ledgerchat.app', sha256_cert_fingerprints: [A, B] },
    }]);
  });
  it('is served as JSON to anyone', async () => {
    expect(isPublicPath('/.well-known/assetlinks.json')).toBe(true);
    vi.stubEnv('ANDROID_APP_CERT_SHA256', A);
    const res = GET();
    expect(res.headers.get('content-type')).toMatch(/^application\/json/);
    expect((await res.json())[0].target.sha256_cert_fingerprints).toEqual([A]);
  });
});
