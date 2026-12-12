import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronsDown, ChevronsUp, GripVertical } from 'lucide-react';
import { Button, Card } from './ui';

/** 上移/下移调整顺序的面板。保存时把新顺序交给 onSave。 */
export function SortList<T>({ title, items, rowKey, render, onClose, onSave }: {
  title: string;
  items: T[];
  rowKey: (x: T) => string | number;
  render: (x: T) => ReactNode;
  onClose: () => void;
  onSave: (list: T[]) => Promise<void>;
}) {
  const [list, setList] = useState(items);
  const [busy, setBusy] = useState(false);
  const move = (i: number, to: number) => {
    if (to < 0 || to >= list.length || to === i) return;
    const next = [...list];
    const [x] = next.splice(i, 1);
    next.splice(to, 0, x);
    setList(next);
  };
  // 按住左侧把手上下拖动排序（鼠标、手指都可以）；按钮保留，作为键盘和兜底操作
  const [drag, setDrag] = useState<{ index: number; offset: number } | null>(null);
  const dragRef = useRef<{ index: number; startY: number; height: number } | null>(null);
  const onGripDown = (e: PointerEvent<HTMLSpanElement>, i: number) => {
    const li = e.currentTarget.closest('li');
    if (!li) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { index: i, startY: e.clientY, height: li.getBoundingClientRect().height };
    setDrag({ index: i, offset: 0 });
  };
  const onGripMove = (e: PointerEvent<HTMLSpanElement>) => {
    const d = dragRef.current;
    if (!d) return;
    let dy = e.clientY - d.startY;
    const steps = Math.trunc(dy / d.height + (dy > 0 ? 0.5 : -0.5));
    const to = Math.max(0, Math.min(list.length - 1, d.index + steps));
    if (to !== d.index) {
      move(d.index, to);
      d.startY += (to - d.index) * d.height;
      d.index = to;
      dy = e.clientY - d.startY;
    }
    setDrag({ index: d.index, offset: dy });
  };
  const onGripUp = () => {
    dragRef.current = null;
    setDrag(null);
  };
  const save = async () => {
    setBusy(true);
    try {
      await onSave(list);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title={title} extra={<><Button variant="ghost" onClick={onClose}>取消</Button><Button variant="primary" loading={busy} onClick={save}>保存排序</Button></>} padded={false}>
      <ol className="sort-list">
        {list.map((x, i) => (
          <li
            key={rowKey(x)}
            className={drag?.index === i ? 'is-dragging' : undefined}
            style={drag?.index === i ? { transform: `translateY(${drag.offset}px)` } : undefined}
          >
            <span
              className="sort-grip"
              aria-hidden="true"
              title="按住拖动排序"
              onPointerDown={(e) => onGripDown(e, i)}
              onPointerMove={onGripMove}
              onPointerUp={onGripUp}
              onPointerCancel={onGripUp}
            >
              <GripVertical size={16} />
            </span>
            <span className="sort-index">{i + 1}</span>
            {render(x)}
            <span className="toolbar-spacer" />
            <Button size="sm" variant="ghost" icon={<ChevronsUp size={14} />} disabled={i === 0} onClick={() => move(i, 0)} aria-label="移到最前" />
            <Button size="sm" variant="ghost" icon={<ArrowUp size={14} />} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="上移" />
            <Button size="sm" variant="ghost" icon={<ArrowDown size={14} />} disabled={i === list.length - 1} onClick={() => move(i, i + 1)} aria-label="下移" />
            <Button size="sm" variant="ghost" icon={<ChevronsDown size={14} />} disabled={i === list.length - 1} onClick={() => move(i, list.length - 1)} aria-label="移到最后" />
          </li>
        ))}
      </ol>
    </Card>
  );
}
