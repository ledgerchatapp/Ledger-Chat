// System layout  No Clerk provider needed (SIWE-native auth)

import { cookies, headers } from 'next/headers'
import { LANDING_TREE_HEADER } from '@/lib/landing/device'
import PAGE_STRINGS from '@/lib/i18n/page-strings.json'
import { dictionaryFile } from '@/lib/i18n/dictionary-file'

import { fontVariables } from './fonts'

// app/globals-compiled.css is no longer imported here. It is a Tailwind
// build of globals.css produced by `build:railway`, so importing it next to
// globals.css shipped the same 600 KB of CSS twice, and a stale local copy
// brought back rules that had since been removed (a 0.6 zoom on every page
// at desktop widths, and serif and monospace fonts on bare headings).
// globals.css already runs through Tailwind via postcss.config.js.

import './globals.css'
// Ledger Chat design standard (tokens, ld-* components, motion): docs/design/NORMA.md.
import './ledger-ds.css'
import './glassmorphism.css'
import './liquid-glass.css'
// The brand over the tokens: texture, lit state, marked line, labels (docs/design/BRAND.md). After the glass, so it wins.
import './brand.css'
// The glass kit on the controls, in the brand's colours. After the brand: it paints with what that leaves on each control.
import './liquid-glass-kit.css'

import './smooth-scroll.css'
// On a phone the same materials are opaque and the screens come in from the side. After the glass, so it wins.
import './phone-solid.css'
// Dark mode, after everything it changes.
import './theme-dark.css'
import './logo-noche.css'











import { walletCookie } from "@/lib/connect/wallet-cookie";
import { AppShellLoader } from "@/components/layout/AppShellLoader";
import { GlassStart } from "@/components/ui/GlassStart";



import { getServerLocale, getT, loadMessages } from '@/lib/i18n/server';
import { pickMessages } from '@/lib/i18n/runtime';
import { CHUNK_RECOVERY_TEXTS, MAX_AUTO_RELOADS, MIN_RELOAD_GAP_MS, RELOAD_WINDOW_MS, decideChunkRecovery } from '@/lib/boot/chunk-recovery';
import { I18nProvider } from '@/lib/i18n/client';
import { urlLanguage } from '@/lib/seo/url-language';
import { edgeCountry, isChatOnlyCountry } from '@/lib/security/geoPolicy';
import { HTML_LANG } from '@/lib/i18n/locales';
import { legacyReadOnlyOn } from '@/lib/communities/legacy';
import { selfHost } from '@/lib/site/self-host';
import { testCopy } from '@/lib/site/test-copy';
import { wireConfig } from '@/lib/wire/config';
import { AppearanceKeeper } from '@/components/theme/AppearanceKeeper';
import { BOOT_SCRIPT, THEME_COLOR } from '@/lib/theme/appearance';

/** New communities are MLS groups unless the operator turned it off (lib/communities/legacy.ts). */
const NEW_COMMUNITIES_MLS = legacyReadOnlyOn();


// No global WalletConnect *wallet* SDK (WalletConnectProvider): it opened a second WalletConnect core and
// relay WebSocket on every page, for a pairing screen nothing in the app shows. Sign-in uses AppKit.

/** What carries the messages in this build (lib/wire/config.ts), for search engines. The texts of the pages: lib/i18n/network.ts. */
const THROUGH = wireConfig() ? '' : ' through XMTP';

export const metadata = {

  title: {

    // Also the title of the chat inside the Android app, which has no wallet (lib/edition/play.ts). The home page has its own.
    default: 'Ledger Chat: private messenger',

    template: '%s | Ledger Chat'

  },

  applicationName: 'Ledger Chat',

  // Every claim here must also be true in the documentation (CLAUDE.md §1).
  description: 'Ledger Chat is a private messenger. A passkey on your device opens your account, with no phone number. Direct messages are encrypted on your device with MLS' + THROUGH + '.',

  keywords: [

    'Ledger Chat', 'ledgerchat',
    'private messenger', 'encrypted messaging', 'passkey', 'MLS',
    'Aztec', 'private payments', 'zero knowledge', 'ledgerchat'

  ],

  authors: [{ name: 'Ledger Chat', url: 'https://ledgerchat.org' }],
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-16x16.png', type: 'image/png', sizes: '16x16' },
      { url: '/favicon.png', type: 'image/png', sizes: '32x32' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icon-512.png', type: 'image/png', sizes: '512x512' },
    ],
    shortcut: '/favicon.png',
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    title: 'Ledger Chat',
    statusBarStyle: 'default',
  },

  creator: 'Ledger Chat',

  publisher: 'Ledger Chat',

  category: 'Technology',

  other: {
    'copyright': 'Copyright 2024-2026 Ledger Chat and its contributors. MIT OR Apache-2.0.',
    'author': 'Ledger Chat',
    'owner': 'Ledger Chat',
    'reply-to': 'help@ledgerchat.org',
    'dc.creator': 'Ledger Chat',
    'dc.publisher': 'Ledger Chat',
    'dc.rights': 'MIT OR Apache-2.0',
    'dc.subject': 'Encrypted messaging, private payments',
  },

  metadataBase: new URL(selfHost() ?? 'https://ledgerchat.org'),

  // No canonical address here: every page below inherits it, and until 30 December 2026 the documentation said that it was a copy of
  // the landing. Each page gives its own (lib/seo/metadata.ts). Nor "index": that is what a page is when nothing is said, and said
  // here it contradicted the pages of the app, which are kept out by lib/seo/routes.ts.
  robots: {

    googleBot: {

      'max-video-preview': -1,

      'max-image-preview': 'large',

      'max-snippet': -1,

    },

  },

  openGraph: {

    title: 'Ledger Chat',

    description: 'A private messenger with no phone number: encrypted direct messages, communities, and voice and video calls.',

    url: 'https://ledgerchat.org',

    siteName: 'Ledger Chat',

    // The image is app/opengraph-image.tsx (the drawn card), which also serves X.

    locale: 'en_US',

    type: 'website',

  },

  twitter: {

    card: 'summary_large_image',

    title: 'Ledger Chat',

    description: 'A private messenger with no phone number: encrypted direct messages, communities, and voice and video calls.',

    site: '@ledgerchatapp',

    creator: '@ledgerchatapp',

  },

}




export const viewport = {

  themeColor: THEME_COLOR.light, // in dark mode BOOT_SCRIPT changes it

  width: 'device-width',

  initialScale: 1,

  // The page is never laid out wider than the screen. Without it, one element wider than a phone
  // made Safari and Chrome lay the whole app out at ~780 px and show it at half size (tablet
  // layout, tiny text), so focusing the message field zoomed in and Send was off screen.
  // Zooming in still works.
  minimumScale: 1,

  // Pinch zoom stays enabled: maximumScale 1 / userScalable false blocked
  // zooming, which fails WCAG 1.4.4 (Resize text) and the Lighthouse
  // meta-viewport audit.
  viewportFit: 'cover',

}



export default async function RootLayout({

  children,

  }: {

  children: React.ReactNode

}) {
  const t = await getT();
  // The language of this request (cookie hl_locale, else Accept-Language): rendered in it from the first byte.
  const locale = await getServerLocale();
  const dictionary = await loadMessages(locale);

  const headersList = await headers();

  const wallet = walletCookie(headersList.get('cookie'));
  // Whether, and nothing else: what the page draws while the chat arrives (components/layout/ChatOpening.tsx).
  const signedIn = (await cookies()).has('hl_session');

  const nonce = headersList.get('x-nonce') || '';
  // A country where the chat opens without its money (lib/security/geoPolicy.ts), or a server that is not ledgerchat.org (lib/site/self-host.ts).
  const chatOnly = selfHost() !== null || isChatOnlyCountry(edgeCountry(headersList));
  // The phone landing (/, a phone; set by middleware.ts from lib/landing/device.ts) is a page of
  // plain HTML: none of the app's fixed layers or providers, which cost frames while scrolling and
  // which it does not use. Its links into the app are full page loads, so the app arrives with
  // this whole shell. Every other request gets the shell below, unchanged.
  // 'mobile' is the phone landing and 'bare' is /play, /guess and /lab: none of them draws the app's shell.
  // 'agent' is /agent/chat, and 'read' /compare and /guides, the same.
  const tree = headersList.get(LANDING_TREE_HEADER) ?? '';
  const withoutShell = ['mobile', 'bare', 'read', 'agent'].includes(tree);
  // A light page carries its own texts, which are few (scripts/page-strings.mjs). The app names the file with all of them
  // (lib/i18n/dictionary-file.ts): the browser downloads it once, instead of 720 KB or more inside every page.
  const few = withoutShell ? pickMessages(dictionary, PAGE_STRINGS[tree as keyof typeof PAGE_STRINGS] ?? []) : undefined;
  const texts = withoutShell ? null : await dictionaryFile(locale);



  // Structured data for search engines. Every statement must also be true in
  // the documentation (CLAUDE.md §1): no company exists yet, the code is
  // open source (MIT OR Apache-2.0), and there is no token.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "https://ledgerchat.org/#organization",
        "name": "Ledger Chat",
        "alternateName": ["LedgerChat", "ledgerchat.org"],
        "disambiguatingDescription": "An open source private messenger. Not accounting software, and not connected to Ledger SAS or its hardware wallets.",
        "description": "Ledger Chat is a private messenger. A passkey on your device opens your account, with no phone number, and direct messages are encrypted on your device with MLS" + THROUGH + ".",
        "url": "https://ledgerchat.org",
        "logo": "https://ledgerchat.org/icon-512.png",
        "email": "help@ledgerchat.org",
        "foundingDate": "2024",
        "sameAs": [
          "https://x.com/ledgerchatapp",
          "https://github.com/ledgerchatapp/Ledger-Chat"
        ]
      },
      {
        "@type": "WebSite",
        "@id": "https://ledgerchat.org/#website",
        "url": "https://ledgerchat.org/",
        "name": "Ledger Chat",
        "publisher": { "@id": "https://ledgerchat.org/#organization" },
        "inLanguage": "en"
      },
      {
        "@type": "WebApplication",
        "@id": "https://ledgerchat.org/#app",
        "name": "Ledger Chat",
        "applicationCategory": "CommunicationApplication",
        "operatingSystem": "Web browser",
        "url": "https://ledgerchat.org/chat",
        "publisher": { "@id": "https://ledgerchat.org/#organization" },
        "description": "A private messenger with no phone number.",
        "featureList": [
          "An account opened with a passkey, which signs in with Ethereum (EIP-4361)",
          "Direct messages encrypted with MLS" + THROUGH,
          NEW_COMMUNITIES_MLS ? "Communities with channels and roles; private ones created since 24 November 2026 are end-to-end encrypted with MLS, public ones are not" : "Communities with channels and roles",
          "Voice and video calls over WebRTC",
          "Payments signed in your own wallet",
          "Private payments proved on your device, in a closed alpha on Aztec Network (Aztec Alpha)"
        ],
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "EUR" }
      },
      {
        "@type": "SoftwareSourceCode",
        "name": "Ledger Chat source code",
        "codeRepository": "https://github.com/ledgerchatapp/Ledger-Chat",
        "programmingLanguage": ["TypeScript", "Noir", "Solidity"],
        "author": { "@id": "https://ledgerchat.org/#organization" },
        "copyrightHolder": { "@id": "https://ledgerchat.org/#organization" },
        "license": ["https://opensource.org/licenses/MIT", "https://www.apache.org/licenses/LICENSE-2.0"],
        "description": "Open source, dual-licensed MIT OR Apache-2.0 at your option."
      }
    ]
  };


  return (

    <html lang={HTML_LANG[locale]} className={`light bg-white ${fontVariables}`} suppressHydrationWarning data-theme="light" data-scroll-behavior="smooth" data-chat-only={chatOnly ? '' : undefined} data-by-invitation={selfHost() && process.env.SELF_HOST_ACCESS !== 'open' ? '' : undefined}
      data-signed-in={signedIn ? '' : undefined}>

      <head>
        {/* Light or dark, before anything is painted (lib/theme/appearance.ts). First of all, so nobody sees the other one go by. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        <meta charSet="utf-8" />
        {/* The texts of the language: they download beside the page and delay nothing that is seen (lib/i18n/client.tsx waits for them). */}
        {texts ? <script async src={texts.path} nonce={nonce} suppressHydrationWarning /> : null}
        {/* Proper viewport already handled by Next.js `viewport` export above */}
        {/* The size of everything on a phone (1 January 2027). The app is drawn in pixels for a page as wide as the phone, and
            that came out smaller than Signal (names of 15 px against 17), so older people could not read it. A phone's page is
            now laid out narrower and shown larger, whole: letters, icons and buttons grow together and the margins stay in
            proportion. The size is 1.12, times the text size chosen in the iPhone's settings (Safari tells it only through
            -apple-system-body, 17 px being the normal one; Chrome on Android already applies the phone's). Never laid out
            under 320 px (300 with the phone's letters larger than normal), and held sideways never under 360 px tall, so that everything still fits.
            It also undoes a page shown at half size: with Safari's page zoom at 50 %, or after WebKit bug 262207 (an installed
            web app that wakes up), the page is 780 px wide or more on a screen of 390. What the browser gives (`raw`) is measured
            and the scale is taken from it, and it is looked at again each time the app comes back. Whoever enlarges the page keeps
            what they chose. If a browser does not obey, the page stays as the browser gives it.
            Only on a phone: data-hl-device also says phone on a tablet under 1024 px, and a tablet keeps its size.
            Wallet in-app browsers (MetaMask, Trust, Coinbase, Rainbow, OKX, Phantom…) draw pages ~10% larger than Safari or
            Chrome on the same phone, so there the size is 0.9 of that, which looks the same.
            On iPhone only a wallet's own browser counts (its name is in the user agent): Safari with a wallet
            extension also has window.ethereum, but draws at the normal size.
            minimum-scale equal to the initial scale keeps the layout at that width even if something
            overflows, so the page is never shrunk to fit. On iOS, maximum-scale equal to the initial scale stops
            Safari zooming into the message field when it is tapped. Since iOS 10 Safari ignores
            maximum-scale for pinch zoom, so pinching still works there (WCAG 1.4.4).
            Android (Chrome and others): the cap is set only while a text field is in use, from the touch
            that focuses it until it loses focus, so typing never zooms and pinch zoom works the rest of
            the time. The cap is also released when the focused field is removed from the page (a sheet closes on
            Send), when a touch never lands focus in a field, when the keyboard closes and when the tab is
            hidden, so pinch zoom can never stay locked. data-hl-device (phone | tablet | desktop) comes
            from the physical screen, so a phone never gets the tablet or desktop layout. The one exception is
            the inner display of a book-style foldable held open in landscape (iPhone Duo: 669 x 951, laid out
            951 px wide): a short side of 600–699 px, a long side of at least 900 and a layout as wide as the
            screen, never wider (lib/layout/mobileViewport.ts, docs/design/IPHONE_DUO.md). Next.js rewrites the tag when it starts and on navigation, so ours is a tag of its own, after it: the last one rules. Theirs is never
            touched, or React does not know it when it starts and puts another, and the whole page was laid out at the other width and then
            again (Lighthouse, 1 Jan 2027: 344 ms blocked). If one comes after ours, ours goes behind it at once. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `(function(){try{
var ua=navigator.userAgent||'';var mobile=/iPhone|iPad|iPod|Android/i.test(ua);
var named=/MetaMaskMobile|TrustWallet|Trust\\/|CoinbaseWallet|CoinbaseBrowser|Rainbow|OKApp|Phantom|imToken|TokenPocket|BitKeep|Bitget|Zerion|BinanceWeb3|Rabby|SafePal|Uniswap/i.test(ua);
var ios=/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
var de=document.documentElement;
var dev=function(){try{var sw=Math.min(screen.width,screen.height);var lw=Math.max(screen.width,screen.height);var coarse=!!(window.matchMedia&&matchMedia('(pointer: coarse)').matches);var fold=(coarse||mobile||ios)&&sw>=600&&sw<700&&lw>=900&&innerWidth>=900&&innerWidth<=lw+60;var d=fold?'tablet':((coarse||mobile||ios)&&sw<768)||(coarse&&screen.width<1024)?'phone':(coarse||mobile||ios)?'tablet':'desktop';if(de.getAttribute('data-hl-device')!==d)de.setAttribute('data-hl-device',d)}catch(e){}};
dev();window.addEventListener('resize',dev,{passive:true});window.addEventListener('orientationchange',dev);
if(!mobile&&!ios)return;
var wallet=!!(named||(window.ethereum&&!ios));
if(wallet)document.documentElement.setAttribute('data-wallet-browser','1');
var width='device-width',scale='1';
var locked=ios;
var tag=function(){return 'width='+width+', initial-scale='+scale+', minimum-scale='+scale+', viewport-fit=cover'+(wallet?', interactive-widget=resizes-content':'')+(locked?', maximum-scale='+scale:'')};
var busy=false,own=null;
var si=function(again){if(busy)return;busy=true;try{var c=tag();if(!own){own=document.createElement('meta');own.setAttribute('name','viewport');own.setAttribute('data-hl','')}
var m=document.querySelectorAll('meta[name="viewport"]'),last=m[m.length-1]===own;if(own.getAttribute('content')!==c)own.setAttribute('content',c);if(again===true||!last)document.head.appendChild(own)}finally{busy=false}};
var mo=null;var watch=function(){try{if(mo)mo.disconnect();var m=document.querySelector('meta[name="viewport"]:not([data-hl])');if(m){mo=new MutationObserver(function(){si(true)});mo.observe(m,{attributes:true,attributeFilter:['content']})}}catch(e){}};
var queued=false;var onHead=function(){si();if(queued)return;queued=true;requestAnimationFrame(function(){queued=false;watch()})};
var LARGER=1.12,NARROW=320,NARROWEST=300,LOWEST=360;
var vv=window.visualViewport,framed=window.parent!==window,want=0,tries=3,pinched=false,plain=false,stuck=false,letters=1,outer=0;
var laid=function(){return de.clientWidth||innerWidth};
var letterSize=function(){if(!ios)return 1;try{var p=document.createElement('i');p.style.cssText='font:-apple-system-body;position:absolute;visibility:hidden';de.appendChild(p);var n=parseFloat(getComputedStyle(p).fontSize);de.removeChild(p);return n>17?Math.min(n/17,1.4):1}catch(e){return 1}};
var fit=function(){try{
width='device-width';scale='1';si();var raw=laid();want=raw;outer=window.outerWidth;dev();
var s=Math.min(screen.width,screen.height),l=Math.max(screen.width,screen.height);
if(plain||framed||!raw||s>=600||de.getAttribute('data-hl-device')!=='phone')return;
var flat=ios?Math.abs(window.orientation||0)===90:screen.width>screen.height;var w=flat?l:s;
letters=letterSize();
var t=Math.max(w/(LARGER*letters*(wallet?0.9:1)),Math.min(w,letters>1?NARROWEST:NARROW));
if(flat)t=Math.max(t,w*Math.min(1,LOWEST/s));
t=Math.round(Math.min(raw,t));if(raw-t<2)return;
want=t;width=String(t);scale=(raw/t).toFixed(4);si();
}catch(e){}};
var look=function(){if(framed||document.hidden)return;si();if(!laid())return;
var cut=!!(vv&&!pinched&&width!=='device-width'&&vv.width<want*0.96);
if(!cut&&Math.abs(laid()-want)<=2){tries=3;return}
if(tries>0){tries--;fit();setTimeout(look,300)}else{plain=true;stuck=cut;fit()}};
var again=function(){if(document.hidden)return;tries=3;if(plain?!stuck:width!=='device-width'&&letterSize()!==letters){plain=false;fit()}setTimeout(look,120);setTimeout(look,900)};
si();fit();watch();document.addEventListener('DOMContentLoaded',function(){si();watch()},{once:true});
try{new MutationObserver(onHead).observe(document.head,{childList:true})}catch(e){}
window.addEventListener('load',again);window.addEventListener('pageshow',again);document.addEventListener('visibilitychange',again);
window.addEventListener('orientationchange',function(){pinched=false;tries=3;fit();setTimeout(look,350);setTimeout(look,900)});
window.addEventListener('resize',function(){if(Math.abs(window.outerWidth-outer)>2){tries=3;fit();setTimeout(look,350)}},{passive:true});
document.addEventListener('touchstart',function(e){if(e.touches&&e.touches.length>1)pinched=true},{capture:true,passive:true});
var wait=0;if(vv)vv.addEventListener('resize',function(){if(pinched)return;clearTimeout(wait);wait=setTimeout(look,300)});
if(ios)return;
var editable=function(el){if(!el||el.nodeType!==1)return false;var t=el.tagName;if(t==='TEXTAREA'||el.isContentEditable)return true;if(t!=='INPUT')return false;return !/^(button|checkbox|radio|range|color|file|image|submit|reset|hidden)$/i.test(el.type||'')};
var on=function(e){var el=e.target&&e.target.closest?e.target.closest('input,textarea,[contenteditable]'):null;if(editable(el)&&!locked){locked=true;si()}};
var chk=function(){if(locked&&!editable(document.activeElement)){locked=false;si()}};
var off=function(){setTimeout(chk,250)};
var arm=function(){setTimeout(chk,900)};
document.addEventListener('touchend',arm,{capture:true,passive:true});
document.addEventListener('visibilitychange',chk);
if(window.visualViewport)window.visualViewport.addEventListener('resize',function(){setTimeout(chk,120)});
var pend=false;try{new MutationObserver(function(){if(locked&&!pend){pend=true;setTimeout(function(){pend=false;chk()},80)}}).observe(document.documentElement,{childList:true,subtree:true})}catch(e){}
document.addEventListener('touchstart',on,{capture:true,passive:true});
document.addEventListener('focusin',on,true);
document.addEventListener('focusout',off,true);
}catch(e){}})();` }} />
        <meta name="apple-mobile-web-app-capable" content="yes" />

        <meta name="apple-mobile-web-app-status-bar-style" content="default" />

        {/* Prevent iOS Safari from auto-detecting phone numbers as links */}

        <meta name="format-detection" content="telephone=no" />

        <meta name="mobile-web-app-capable" content="yes" />

        {/*  localStorage  sessionStorage polyfill for incognito (iOS/Android) 

            Runs BEFORE any script so WalletConnect pairing data can be stored.

            In iOS Safari Private, localStorage quota is 0  this patches it

            with sessionStorage so WC v2 sessions survive within the tab. */}

        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `(function(){

  try{

    window.localStorage.setItem('__humanid_probe__','1');

    window.localStorage.removeItem('__humanid_probe__');

  }catch(e){

    try{

      var _ss=window.sessionStorage;

      Object.defineProperty(window,'localStorage',{

        configurable:true,enumerable:true,

        get:function(){return _ss;}

      });

      // V06: the chat tells the person that nothing stays on this device (components/system/DeviceChecks).
      document.documentElement.setAttribute('data-hl-storage','session');

    }catch(e2){}

  }

})();` }} />

        {/*  Global ChunkLoadError Recovery 

            Catches router-level dynamic import failures (stale deployment)

            that bubble past React Error Boundaries. */}

        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `(function(){

  // ?????? ChunkLoadError Recovery v2 ??????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????

  // After a Railway deploy, old JS chunk URLs (with old content hashes) return

  // 404. This causes React hydration failures and broken layouts. The fix:

  // 1. Detect the error  2. Clear ALL SW caches  3. Hard-reload from server

  var RELOAD_KEY = 'chunk_reload_v2';

  var RELOAD_TS_KEY = 'chunk_reload_ts';



  function isChunkError(msg) {

    return msg && (

      msg.includes('ChunkLoadError') ||

      msg.includes('dynamically imported module') ||

      msg.includes('Failed to fetch dynamically') ||

      msg.includes('Loading chunk') ||

      msg.includes('Loading CSS chunk')

    );

  }



  // V01 (18 Dec 2026): at most ${MAX_AUTO_RELOADS} automatic reloads in ${RELOAD_WINDOW_MS / 1000} s, then a panel that says
  // what happened, with a Reload button (lib/boot/chunk-recovery.ts). It reloaded every 10 s for ever.
  var decide = ${decideChunkRecovery.toString()};
  var TEXTS = ${JSON.stringify({ title: t(CHUNK_RECOVERY_TEXTS.title), body: t(CHUNK_RECOVERY_TEXTS.body), button: t(CHUNK_RECOVERY_TEXTS.button) }).replace(/</g, '\\u003c')};
  var shown = false;
  function showRecoveryPanel() {
    if (shown || !document.body) return;
    shown = true;
    var box = document.createElement('div');
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-live', 'assertive');
    box.setAttribute('data-chunk-recovery', '1');
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;background:rgb(var(--b-fff9f2, 255 249 242));color:rgb(var(--t-141900, 20 25 0));font:16px/1.5 system-ui,-apple-system,sans-serif;text-align:center';
    var inner = document.createElement('div');
    inner.style.cssText = 'max-width:420px';
    var h = document.createElement('h1'); h.textContent = TEXTS.title; h.style.cssText = 'font-size:20px;font-weight:600;margin:0 0 8px';
    var p = document.createElement('p'); p.textContent = TEXTS.body; p.style.cssText = 'margin:0 0 20px;color:rgb(var(--t-4b4f3b, 75 79 59))';
    var b = document.createElement('button'); b.type = 'button'; b.textContent = TEXTS.button;
    b.style.cssText = 'min-height:48px;padding:0 24px;border-radius:999px;border:0;background:rgb(var(--b-141900, 20 25 0));color:rgb(var(--t-fff9f2, 255 249 242));font:inherit;font-weight:600;cursor:pointer';
    b.onclick = function() { try { sessionStorage.removeItem(RELOAD_TS_KEY); } catch (e) {} clearAndReload(); };
    inner.appendChild(h); inner.appendChild(p); inner.appendChild(b); box.appendChild(inner);
    document.body.appendChild(box);
    try { b.focus(); } catch (e) {}
  }

  // Set once this page has started a reload: later chunk errors of the same page are ignored.
  var reloading = false;
  function clearCachesAndReload() {
    if (reloading) return;
    var now = Date.now();
    var history = [];
    try { history = JSON.parse(sessionStorage.getItem(RELOAD_TS_KEY) || '[]'); } catch (e) { history = []; }
    var d = decide(history, now, ${MAX_AUTO_RELOADS}, ${RELOAD_WINDOW_MS}, ${MIN_RELOAD_GAP_MS});
    // 'wait' on a page that did not start a reload itself: the reload a few seconds ago did not
    // help, so the page says so instead of staying broken without a word.
    if (d.action === 'wait' || d.action === 'stop') {
      if (document.body) showRecoveryPanel(); else document.addEventListener('DOMContentLoaded', showRecoveryPanel, { once: true });
      return;
    }
    try { sessionStorage.setItem(RELOAD_TS_KEY, JSON.stringify(d.history)); } catch (e) {}
    reloading = true;
    clearAndReload();
  }

  var asked = 0;
  function clearAndReload() {
    // Not in the middle of a payment (lib/aztec/single-flight.ts moneyMoving): it would be lost. Half an hour at most.
    var moving = false; try { moving = !!window.__hlMoneyMoving && window.__hlMoneyMoving(); } catch (e) {}
    if (moving && asked++ < 1800) { setTimeout(clearAndReload, 1000); return; }
    // Tell the Service Worker to clear all its caches before we reload

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {

      var mc = new MessageChannel();

      mc.port1.onmessage = function() { window.location.reload(true); };

      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_ALL_CACHES' }, [mc.port2]);

      // Fallback: reload after 800ms even if SW doesn't respond

      setTimeout(function() { window.location.reload(true); }, 800);

    } else {

      // No SW ??? also manually delete caches via CacheStorage API

      if (window.caches) {

        window.caches.keys().then(function(keys) {

          return Promise.all(keys.map(function(k) { return window.caches.delete(k); }));

        }).then(function() { window.location.reload(true); }).catch(function() { window.location.reload(true); });

      } else {

        window.location.reload(true);

      }

    }

  }

  window.addEventListener('unhandledrejection', function(event) {
    var msg = event.reason ? (event.reason.message || event.reason.name || String(event.reason) || '') : '';
    if (isChunkError(msg)) {
      event.preventDefault();
      clearCachesAndReload();
    }
    // Non-chunk errors: log to console only — do NOT show visible red divs in production
  });

  // 31 Dec 2026: a button that catches its own failure says «Try again», and nothing of the above hears of it: the piece it needs went
  // away with a deploy, and it fails at each press until the page is loaded again. The element that did not load does say so, always.
  // Only when the server answers that it is not there: with no connection, trying again is right.
  function pieceLost(el) {
    var at = el.tagName === 'SCRIPT' ? el.src : el.tagName === 'LINK' && el.rel === 'stylesheet' ? el.href : '';
    if (!at || at.indexOf(location.origin + '/_next/static/') !== 0) return;
    fetch(at, { method: 'HEAD', cache: 'no-store' }).then(function(r) { if (r.status === 404) clearCachesAndReload(); }).catch(function() {});
  }

  window.addEventListener('error', function(event) {
    if (event.target && event.target.tagName) { pieceLost(event.target); return; }
    var msg = (event.message || '') + ' ' + (event.filename || '') + ':' + (event.lineno || '');
    if (isChunkError(msg)) {
      clearCachesAndReload();
    }
    // Non-chunk errors: log to console only — do NOT show visible red divs in production
  }, true);

  // Clean up only the retired /ledger-sw.js worker if still lingering, without wiping /sw.js
  // or forcing a hard reload on every new tab (ChunkLoadError recovery above already handles
  // stale deployment chunks safely if one ever misses).
  if (typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then(function(regs) {
        if (regs && regs.length > 0) {
          Promise.all(regs.map(function(r) { return r.unregister(); })).then(function() {
            if (window.caches) {
              caches.keys().then(function(keys) {
                Promise.all(keys.map(function(k) { return caches.delete(k); })).then(function() {
                  window.location.reload(true);
                });
              });
            }
          });
        }
      });
    }
  } else if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(function(regs) {
      for (var i = 0; i < regs.length; i++) {
        var url = (regs[i].active && regs[i].active.scriptURL) || '';
        if (url.endsWith('/ledger-sw.js')) {
          regs[i].unregister().catch(function(){});
        }
      }
    }).catch(function(){});
  }

})();` }} />

        <script

          nonce={nonce} suppressHydrationWarning

          type="application/ld+json"

          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}

        />

      </head>

      <body

        className="bg-white text-black antialiased selection:bg-black/10 transition-colors duration-300"

        suppressHydrationWarning

      >

        {/* Cloudflare hides e-mail addresses behind a link that only works with JavaScript, also the ones to report a child at risk
            or to delete the account. This note tells it to leave them as they are, from here to the end of the page. */}
        <span hidden dangerouslySetInnerHTML={{ __html: '<!--email_off-->' }} />

        {/* A copy of the app to try things on (lib/site/test-copy.ts): it looks the same, and nobody should take one for the other. */}
        {testCopy() ? (
          <p className="pointer-events-none fixed left-1/2 top-[env(safe-area-inset-top)] z-[9999] -translate-x-1/2 rounded-b-lg bg-ink px-3 py-0.5 text-xs font-medium text-paper">
            {t('Test copy')}
          </p>
        ) : null}



        <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-[9999] bg-black text-white px-4 py-2 rounded-lg font-bold text-sm">

          {t("Skip to main content")}

        </a>

        <I18nProvider locale={locale} urlLocale={await urlLanguage()} messages={few ?? (texts ? undefined : {})} file={texts?.path}>
        {/* The app's shell (components/layout/AppShell.tsx). The phone landing, /play and /lab neither draw nor download it. */}
        <AppearanceKeeper />
        {withoutShell ? <>{children}<GlassStart /></> : <AppShellLoader cookies={wallet}>{children}</AppShellLoader>}
        </I18nProvider>

      </body>

    </html>

  )

}



