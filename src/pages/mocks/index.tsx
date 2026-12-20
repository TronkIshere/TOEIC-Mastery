import { examLinks } from '../../site/content';
export { Mocks as default } from '../../mocks';

export function getStaticProps() {
  return { props: { links: examLinks } };
}
