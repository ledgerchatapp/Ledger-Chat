import type { Viewport } from 'next';
import { publicMetadata } from '@/lib/seo/metadata';
import localFont from 'next/font/local';
import { Overlap } from '@/components/play/Overlap';

/** Overlap, the game whose stages are wallpapers in Ledger Chat (docs/launch/OVERLAP.md). */
// Per request, like every public page: the script nonce of the security policy changes each time.
export const dynamic = 'force-dynamic';

// Archivo, SIL Open Font License 1.1 (github.com/Omnibus-Type/Archivo): the letter of the launch films.
const archivo = localFont({ src: '../../components/play/archivo-var.woff2', variable: '--play-font', weight: '100 900', display: 'swap', declarations: [{ prop: 'font-stretch', value: '62% 125%' }] });

const TITLE = 'Overlap: how far can you take the conversation?';
const DESCRIPTION = 'Two equal chat bubbles that touch become the next one. Climb eight stages and use each sky as a wallpaper in Ledger Chat. Free, no ads, nothing to install.';

export const generateMetadata = () => publicMetadata({ path: '/play', title: TITLE, description: DESCRIPTION, ownPicture: true });
export const viewport: Viewport = { themeColor: '#fdf6ec' };

export default function Page() {
  // The sky of each stage has its own colours, the same in light and in dark mode.
  return <div data-tone="fixed" style={{ display: 'contents' }}><Overlap fontClass={archivo.variable} /></div>;
}
