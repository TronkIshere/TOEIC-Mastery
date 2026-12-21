import type { AppProps } from 'next/app';
import Head from 'next/head';
import { LessonBriefCard } from '../lesson-brief';
import { App } from '../app';
import { Link } from '../common/navigation';
import { authoring } from '../content';
import { pages, privatePages, type PageInfo } from '../site/metadata';
import '../styles.css';
import '../common/motion.css';

function ReadingPreview({ title, description, blocks, links, brief }: PageInfo) {
  return <article className="mx-auto max-w-4xl space-y-4">
    <h1 className="text-2xl font-bold">{title}</h1>
    {brief ? <LessonBriefCard brief={brief} /> : !blocks?.length && <p>{description}</p>}
    {blocks?.map(block => block.kind === 'paragraph' ? <p key={block.id}>{block.text}</p>
      : <div key={block.id} className="overflow-auto"><table><tbody>
        {block.rows.map((row, i) => <tr key={i}>{row.map((cell, j) =>
          <td className="border border-line p-2" key={j}>{cell}</td>)}</tr>)}
      </tbody></table></div>)}
    {!!links?.length && <ul>{links.map(link => <li key={link.to}>
      <Link className="block py-1 text-brand underline" to={link.to}>{link.label}</Link>
    </li>)}</ul>}
  </article>;
}

export default function StudyApp({ Component, pageProps, router }: AppProps<PageInfo>) {
  const route = router.pathname;
  const [label, summary] = pages[route] ?? pages['/404'];
  const title = pageProps.title ?? label;
  const description = pageProps.description ?? summary;
  const url = process.env.NEXT_PUBLIC_SITE_URL + (pageProps.canonical ?? (route === '/' ? '/' : route + '/'));
  const privatePage = authoring || privatePages.has(route);
  return <>
    <Head>
      <title>{`${title} | English 900 Study Lab`}</title>
      <meta name="description" content={description} />
      {privatePage ? <meta name="robots" content="noindex, nofollow" /> : <link rel="canonical" href={url} />}
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content={pageProps.blocks ? 'article' : 'website'} />
      <meta property="og:locale" content="vi_VN" />
      <meta property="og:site_name" content="English 900 Study Lab" />
      <meta property="og:image" content={`${process.env.NEXT_PUBLIC_SITE_URL}/english-900-share.png`} />
      <meta property="og:image:alt" content="TOEIC Mastery · English 900 Study Lab" />
      <meta name="twitter:card" content="summary_large_image" />
      {!privatePage && <meta property="og:url" content={url} />}
    </Head>
    <App preview={<ReadingPreview {...pageProps} title={title} description={description} />}>
      {data => <Component {...data} brief={pageProps.brief} />}
    </App>
  </>;
}
