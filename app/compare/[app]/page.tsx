import { notFound } from 'next/navigation';
import { ReadPage } from '@/components/read/ReadPage';
import { publicMetadata } from '@/lib/seo/metadata';
import { readingPage } from '@/lib/seo/pages';

/** /compare/<app>: Ledger Chat next to one app (lib/seo/pages/compare.ts). */
export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ app: string }> };
const find = async ({ params }: Props) => readingPage(`/compare/${(await params).app}`);

export async function generateMetadata(props: Props) {
  const page = await find(props);
  return page ? publicMetadata({ path: page.path, title: page.title, description: page.description, type: 'article', feed: true }) : {};
}
export default async function Page(props: Props) {
  const page = await find(props);
  if (!page) notFound();
  return <ReadPage page={page} />;
}
