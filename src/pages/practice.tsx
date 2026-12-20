import type { StudyProps } from '../app';
import { Setup } from '../practice';

export default function PracticePage(props: StudyProps) {
  return <Setup {...props} area="practice" />;
}
