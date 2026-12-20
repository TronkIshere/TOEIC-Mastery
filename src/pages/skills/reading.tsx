import type { StudyProps } from '../../app';
import { Setup } from '../../practice';

export default function ReadingPage(props: StudyProps) {
  return <Setup {...props} area="reading" />;
}
