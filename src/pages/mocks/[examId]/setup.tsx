import type { GetStaticPropsContext } from 'next';
import { examLinks } from '../../../site/content';
export { MockSetup as default } from '../../../mocks';

export function getStaticPaths() {
  return { paths: examLinks.map(({ id }) => ({ params: { examId: id } })), fallback: false };
}

export function getStaticProps({ params }: GetStaticPropsContext<{ examId: string }>) {
  const exam = examLinks.find(item => item.id === params!.examId)!;
  return { props: {
    title: exam.label, canonical: exam.to,
    description: `${exam.label} gồm 100 câu Listening và 100 câu Reading. Kiểm tra tai nghe và âm lượng trước khi bắt đầu.`,
    links: [{ label: 'Xem các đề thi thử khác', to: '/mocks/' }],
  } };
}
