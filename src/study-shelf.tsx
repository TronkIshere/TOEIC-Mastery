import { Backpack, Bike, Book, BriefcaseBusiness, Camera, Clock, Coffee, Fan, Gift, Guitar, LampDesk,
  Laptop, Luggage, Printer, Smartphone, Trophy, Umbrella, type LucideIcon } from 'lucide-react';

const items: Record<string, [LucideIcon | null, string]> = {
  camera: [Camera, 'Máy ảnh'], clock: [Clock, 'Đồng hồ'], backpack: [Backpack, 'Ba lô'],
  laptop: [Laptop, 'Máy tính xách tay'], printer: [Printer, 'Máy in'], suitcase: [Luggage, 'Va li'],
  guitar: [Guitar, 'Đàn ghi-ta'], umbrella: [Umbrella, 'Ô'], kettle: [null, 'Ấm đun nước'],
  book: [Book, 'Sách'], briefcase: [BriefcaseBusiness, 'Cặp tài liệu'], trophy: [Trophy, 'Cúp'],
  gift: [Gift, 'Hộp quà'], lamp: [LampDesk, 'Đèn bàn'], phone: [Smartphone, 'Điện thoại'],
  mug: [Coffee, 'Cốc'], bicycle: [Bike, 'Xe đạp'], fan: [Fan, 'Quạt'],
};

export function Shelf({ objects }: { objects: string[] }) {
  return <figure className="mx-auto mb-4 max-w-lg">
    <figcaption className="mb-2 text-sm text-muted">Nghe bốn mô tả và chọn câu khớp với hình minh họa.</figcaption>
    <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#805435] p-2 shadow-md">
      {objects.map((name, i) => {
        const [Icon, label] = items[name];
        return <div key={name} role="img" aria-label={`${label}, hàng ${i < 3 ? 'trên' : 'dưới'}, cột ${i % 3 + 1}`}
          className="grid aspect-[5/4] place-items-center rounded-sm bg-linear-to-b from-[#ebdac5] to-[#fff9ef] text-[#1e4668] shadow-inner">
          {Icon ? <Icon aria-hidden="true" className="size-3/5" strokeWidth={1.6} /> :
            <svg viewBox="0 0 48 48" className="size-3/5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round">
              <path d="M12 17h21q7 11 4 23H11Q9 34 11 28L3 16l10 6m3-5C16 2 34 2 34 17m0 4c14-8 13 17 3 13M20 13h6" />
            </svg>}
        </div>;
      })}
    </div>
  </figure>;
}
