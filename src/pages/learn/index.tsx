import { chapterLinks } from '../../site/content';
export { Learn as default } from '../../learn';

export function getStaticProps() {
  return { props: { links: chapterLinks } };
}
