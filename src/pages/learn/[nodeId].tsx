import type { GetStaticPropsContext } from 'next';
import { lessonPage, lessonPaths } from '../../site/content';
export { Learn as default } from '../../learn';

export function getStaticPaths() {
  return { paths: lessonPaths.map(nodeId => ({ params: { nodeId } })), fallback: false };
}

export function getStaticProps({ params }: GetStaticPropsContext<{ nodeId: string }>) {
  return { props: lessonPage(params!.nodeId) };
}
