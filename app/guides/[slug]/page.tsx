import { notFound } from 'next/navigation';
import { ReadPage } from '@/components/read/ReadPage';
import { publicMetadata } from '@/lib/seo/metadata';
import { readingPage } from '@/lib/seo/pages';

/** /guides/<name>: one answer (lib/seo/pages/guides.ts). */
export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };
const find = async ({ params }: Props) => readingPage(`/guides/${(await params).slug}`);

export async function generateMetadata(props: Props) {
  const page = await find(props);
  return page ? publicMetadata({ path: page.path, title: page.title, description: page.description, type: 'article', feed: true }) : {};
}
export default async function Page(props: Props) {
  const page = await find(props);
  if (!page) notFound();
  return <ReadPage page={page} />;
}
