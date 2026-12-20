import type { StudyProps } from '../app';
import { Setup } from '../practice';

export default function TestsPage(props: StudyProps) {
  return <Setup {...props} area="tests" />;
}
