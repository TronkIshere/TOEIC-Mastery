import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Search } from 'lucide-react';
import { fold } from './content';
import { progressPercent, type TopicRow } from './learning-stats';
import { card, inputStyle, secondary } from './ui';

function topicLink(id: string, test: boolean, resume: boolean) {
  const mode = test ? 'test' : 'practice';
  let path = test ? '/tests?' : '/practice?';
  if (id.startsWith('structure-')) path = `/structure?mode=structure-${mode}&`;
  if (/^part-[1-7]$/.test(id)) {
    const area = /^part-[1-4]$/.test(id) ? 'listening' : 'reading';
    path = `/skills/${area}?mode=part-${mode}&`;
  }
  return `${path}skill=${id}${resume ? '&pending=yes' : ''}`;
}

function TopicPool({ row, test = false }: { row: TopicRow; test?: boolean }) {
  const goal = test ? row.testGoal : row.practiceGoal;
  const done = test ? row.tests : row.practice;
  const label = test ? 'Kiểm tra' : 'Luyện';
  const left = goal - done;
  return <Link to={topicLink(row.id, test, done > 0 && left > 0)}
    aria-label={`${label} · ${row.title} · ${done}/${goal} câu, còn ${left} câu`}
    className="group block min-w-0 rounded-md py-1 text-sm">
    <span className="flex flex-wrap items-center justify-between gap-x-1">
      <span className={`inline-flex items-center gap-1 font-semibold group-hover:underline ${test ? 'text-good' : 'text-brand'}`}>
        {label}<ArrowUpRight size={14} aria-hidden="true" />
      </span>
      <span className="font-semibold tabular-nums">{done}/{goal}</span>
    </span>
    <span className="my-1.5 block h-1.5 overflow-hidden rounded-full bg-line">
      <span className={`block h-full rounded-full ${test ? 'bg-good' : 'bg-brand'}`}
        style={{ width: goal ? `${100 * done / goal}%` : 0, minWidth: done ? 2 : 0 }} />
    </span>
    <span className="text-xs text-muted">{left ? `Còn ${left} câu` : 'Đã làm đủ'}</span>
  </Link>;
}

const previewSize = 5;

export function TopicBreakdown({ rows }: { rows: TopicRow[] }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState(false);
  const needle = fold(query);
  const pending = (row: TopicRow) => row.left > 0 && row.practice + row.tests > 0;
  const visible = rows.filter(row => {
    if (needle && !fold(row.title).includes(needle)) return false;
    switch (filter) {
      case 'active': return pending(row);
      case 'new': return !row.practice && !row.tests;
      case 'complete': return !row.left;
      case 'practice': return row.practice < row.practiceGoal;
      case 'test': return row.tests < row.testGoal;
      default: return true;
    }
  }).sort((a, b) => Number(!a.left) - Number(!b.left) || a.left - b.left);
  const shown = expanded ? visible : visible.slice(0, previewSize);
  return <section aria-labelledby="topic-breakdown" className={`${card} mt-5 p-4 sm:p-5`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 id="topic-breakdown" className="text-lg font-bold">Tiến độ từng chuyên đề</h2>
        <p className="mt-1 text-sm text-muted">{rows.filter(pending).length} đang làm · {rows.filter(r => !r.left).length}/{rows.length} hoàn thành</p>
      </div>
      <div className="flex w-full flex-col gap-2 sm:flex-row xl:w-auto">
        <label className="relative flex-1">
          <Search size={16} aria-hidden="true" className="absolute top-3.5 left-3 text-muted" />
          <input type="search" aria-label="Tìm chuyên đề" placeholder="Tìm chuyên đề" className={`${inputStyle} pl-9`}
            value={query} onChange={e => { setQuery(e.target.value); setExpanded(false); }} />
        </label>
        <select aria-label="Lọc tiến độ chuyên đề" className={`${inputStyle} sm:w-auto`} value={filter}
          onChange={e => { setFilter(e.target.value); setExpanded(false); }}>
          <option value="">Tất cả chuyên đề</option>
          <option value="active">Đang làm</option>
          <option value="practice">Còn câu luyện</option>
          <option value="test">Còn câu kiểm tra</option>
          <option value="new">Chưa bắt đầu</option>
          <option value="complete">Đã hoàn thành</option>
        </select>
      </div>
    </div>
    <ul className="mt-4 divide-y divide-line border-y border-line">
      {shown.map(row => <li key={row.id} className="grid grid-cols-2 items-center gap-x-5 gap-y-2 py-3 lg:grid-cols-[1.4fr_1fr_1fr] lg:gap-x-8">
        <div className="col-span-2 lg:col-span-1">
          <h3 className="font-semibold">{row.title}</h3>
          <p className="mt-1 text-sm text-muted">
            <span className="font-semibold tabular-nums">{progressPercent(row.practice + row.tests, row.practiceGoal + row.testGoal)}</span>
            {' · '}{row.left ? `Còn tổng cộng ${row.left} câu` : 'Đã hoàn thành'}
          </p>
        </div>
        <TopicPool row={row} />
        <TopicPool row={row} test />
      </li>)}
    </ul>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <p aria-live="polite" className="text-sm text-muted">
        {visible.length ? `Hiển thị ${shown.length}/${visible.length} chuyên đề` : 'Không có chuyên đề phù hợp.'}
      </p>
      {visible.length > previewSize && <button type="button" aria-expanded={expanded} className={secondary}
        onClick={() => {
          if (expanded) document.getElementById('topic-breakdown')?.scrollIntoView({ block: 'center' });
          setExpanded(!expanded);
        }}>{expanded ? 'Thu gọn' : `Xem tất cả ${visible.length} chuyên đề`}</button>}
    </div>
  </section>;
}
