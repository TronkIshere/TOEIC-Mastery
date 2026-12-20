import type { StudyProps } from '../app';
import { Setup } from '../practice';

export default function StructurePage(props: StudyProps) {
  return <Setup {...props} area="structure" />;
}
