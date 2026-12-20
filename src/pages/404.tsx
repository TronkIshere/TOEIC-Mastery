import { Link } from '../common/navigation';

export default function NotFound() {
  return <><h1 className="text-2xl font-bold">Không tìm thấy trang</h1>
    <Link to="/" className="text-brand underline">Về trang chủ</Link></>;
}
