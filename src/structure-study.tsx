import { useState } from 'react';
import { Link } from './common/navigation';
import { card, inputStyle, secondary } from './common/ui';

const patterns = [
  { id: 'SV', translation: 'Các kiện hàng đặt hôm qua đã đến.', spans: [
    ['The items ordered yesterday', 'S · Chủ ngữ', 'Cụm danh từ có head noun là items. Cụm phân từ ordered yesterday bổ nghĩa cho items.'],
    ['have arrived', 'V · Cụm động từ hữu hạn', 'Have mang dấu hiệu hòa hợp và thì. Arrived là phân từ trong chuỗi động từ. Arrive ở đây dùng nội động.'],
  ], contrast: 'Trong “The items have arrived at the warehouse”, cụm at the warehouse có thể lược bỏ mà vẫn giữ nghĩa cốt lõi của arrive.' },
  { id: 'SVO', translation: 'Chuyên viên phân tích đã chỉnh lại bản dự báo.', spans: [
    ['The analyst', 'S · Chủ ngữ', 'Cụm danh từ chỉ người thực hiện việc chỉnh sửa.'],
    ['revised', 'V · Cụm động từ hữu hạn', 'Revised ở thì quá khứ đơn, dùng ngoại động với nghĩa chỉnh sửa.'],
    ['the forecast', 'O · Tân ngữ trực tiếp', 'Cụm danh từ chỉ nội dung được chỉnh sửa.'],
  ], contrast: 'Trong “The analyst revised the forecast carefully”, trạng từ carefully bổ sung cách thực hiện và mẫu cốt lõi vẫn là SVO.' },
  { id: 'SVC', translation: 'Lối vào vẫn đi được.', spans: [
    ['The entrance', 'S · Chủ ngữ', 'Cụm danh từ chỉ nơi có trạng thái được mô tả.'],
    ['remained', 'V · Cụm động từ hữu hạn', 'Động từ nối ở thì quá khứ đơn, diễn tả một trạng thái tiếp diễn.'],
    ['accessible', 'C · Bổ ngữ cho chủ ngữ', 'Tính từ mô tả tình trạng của lối vào.'],
  ], contrast: 'Trong “The caretaker opened the entrance”, the entrance là tân ngữ của opened. Accessible trong mẫu SVC mô tả chủ ngữ.' },
  { id: 'SVA', translation: 'Điểm đón nằm phía sau nhà ga.', spans: [
    ['The pickup point', 'S · Chủ ngữ', 'Cụm danh từ chỉ địa điểm cần xác định vị trí.'],
    ['is', 'V · Cụm động từ hữu hạn', 'Dạng hiện tại số ít của be, dùng để định vị trong câu này.'],
    ['behind the terminal', 'A · Thành phần chỉ nơi chốn', 'Cụm giới từ hoàn thành ý định vị của is. Chỉ “The pickup point is” sẽ thiếu thông tin cho cách dùng này.'],
  ], contrast: 'Trong “The courier waited behind the terminal”, waited đã diễn đạt được hành động. Cụm vị trí chỉ bổ sung thông tin.' },
  { id: 'SVOO', translation: 'Lễ tân đã gửi cho khách mã ra vào.', spans: [
    ['The receptionist', 'S · Chủ ngữ', 'Cụm danh từ chỉ người gửi.'],
    ['sent', 'V · Cụm động từ hữu hạn', 'Dạng quá khứ của send với hai tân ngữ đứng sau.'],
    ['the visitor', 'O · Tân ngữ gián tiếp', 'Cụm danh từ chỉ người nhận mã.'],
    ['an access code', 'O · Tân ngữ trực tiếp', 'Cụm danh từ chỉ thứ được gửi.'],
  ], contrast: '“The receptionist sent an access code to the visitor” diễn đạt cùng việc gửi. Người nhận lúc này nằm trong cụm giới từ bắt đầu bằng to.' },
  { id: 'SVOC', translation: 'Dung dịch xịt làm kính không còn vệt.', spans: [
    ['The spray', 'S · Chủ ngữ', 'Cụm danh từ chỉ tác nhân gây ra kết quả.'],
    ['left', 'V · Cụm động từ hữu hạn', 'Dạng quá khứ của leave với nghĩa làm cho một vật ở trạng thái nào đó.'],
    ['the glass', 'O · Tân ngữ trực tiếp', 'Cụm danh từ chỉ vật có trạng thái bị thay đổi.'],
    ['streak-free', 'C · Bổ ngữ cho tân ngữ', 'Tính từ diễn tả tình trạng của kính sau khi xịt.'],
  ], contrast: 'Trong “The cleaner wiped the glass carefully”, carefully mô tả cách lau. Streak-free mô tả tình trạng của kính.' },
  { id: 'SVOA', translation: 'Nhân viên giao hàng đặt thùng giữ lạnh cạnh quầy tiếp nhận.', spans: [
    ['The courier', 'S · Chủ ngữ', 'Cụm danh từ chỉ người đặt thùng.'],
    ['put', 'V · Cụm động từ hữu hạn', 'Put dùng với nghĩa đặt một vật vào một vị trí. Dạng quá khứ của put có cùng cách viết.'],
    ['the cooler', 'O · Tân ngữ trực tiếp', 'Cụm danh từ chỉ vật được đặt.'],
    ['beside the intake desk', 'A · Thành phần chỉ nơi chốn', 'Cụm giới từ nêu vị trí mà thùng được đặt. Vị trí hoàn thành cách dùng này của put.'],
  ], contrast: 'Trong “The courier opened the cooler beside the intake desk”, opened the cooler đã đủ diễn đạt hành động. Vị trí là thông tin bổ sung.' },
];

export function StructureStudy({ guideId, initialPattern }: { guideId?: string; initialPattern?: string }) {
  const [patternId, setPatternId] = useState(initialPattern ?? patterns[0].id);
  const pattern = patterns.find(item => item.id === patternId) ?? patterns[0];
  return <section className={`${card} p-6`}>
    <h2 className="text-xl font-bold">Từ loại và vai trò cú pháp</h2>
    <label className="mt-4 block max-w-xs text-sm font-semibold">
      Mẫu mệnh đề
      <select className={`${inputStyle} mt-1`} value={pattern.id} onChange={event => setPatternId(event.target.value)}>
        {patterns.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}
      </select>
    </label>
    <p className="mt-4 text-sm text-muted">Mở từng cụm để xem vai trò của nó trong câu.</p>
    <div className="my-3 flex flex-wrap items-start gap-2" key={pattern.id}>
      {pattern.spans.map(([text, role, analysis], i) =>
        <details className="arrive unfold max-w-full rounded-lg bg-tint p-2" style={{ animationDelay: `${70 * i}ms` }} key={text}>
          <summary lang="en" className="min-h-8 font-semibold">{text}</summary>
          <div className="max-w-xs space-y-1 px-1 pb-1 text-sm"><p className="font-semibold">{role}</p><p>{analysis}</p></div>
        </details>)}
    </div>
    <p>{pattern.translation}</p>
    <p className="mt-3 max-w-prose text-sm text-muted">{pattern.contrast}</p>
    <div className="mt-4 flex flex-wrap gap-3">
      {guideId && <Link className={secondary} to={`/learn/${guideId}`}>Mở bài 14F.1</Link>}
      <a className={secondary} href="https://learnenglish.britishcouncil.org/free-resources/grammar/english-grammar-reference/clause-structure-verb-patterns">Tham khảo British Council</a>
    </div>
  </section>;
}
