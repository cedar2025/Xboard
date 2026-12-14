import { useMemo, useState } from 'react';
import { ArrowUpDown, CalendarClock, Eye, EyeOff, Image as ImageIcon, Megaphone, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { formatDate } from '../../lib/format';
import type { Notice } from '../../lib/types';
import { Badge, Button, Card, Empty, Field, Input, Menu, PageHeader, Segmented, Spinner, Switch } from '../../components/ui';
import { Drawer, useFeedback } from '../../components/feedback';
import { TagInput } from '../../components/TagInput';
import { MarkdownEditor, MarkdownView } from '../../components/Markdown';
import { SortList } from '../../components/SortList';
import { toLocalInput } from '../../lib/format';

function NoticeForm({ notice, onClose, onSaved }: { notice: Notice | null; onClose: () => void; onSaved: () => void }) {
  const fb = useFeedback();
  const [title, setTitle] = useState(notice?.title ?? '');
  const [content, setContent] = useState(notice?.content ?? '');
  const [imgUrl, setImgUrl] = useState(notice?.img_url ?? '');
  const [tags, setTags] = useState<string[]>(notice?.tags ?? []);
  const [show, setShow] = useState(notice ? !!notice.show : true);
  const scheduled = !!notice?.publish_at && notice.publish_at > Date.now() / 1000;
  const [later, setLater] = useState(scheduled);
  const [publishAt, setPublishAt] = useState(() => toLocalInput(scheduled ? notice!.publish_at! * 1000 : Date.now() + 3600_000));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!title.trim()) return setError('请填写标题');
    if (!content.trim()) return setError('请填写公告内容');
    const at = later ? Math.floor(new Date(publishAt).getTime() / 1000) : null;
    if (later && (!at || at <= Date.now() / 1000)) return setError('定时发布时间要晚于现在');
    setBusy(true);
    setError('');
    try {
      // 与旧后台提交的字段一致
      await api.post('/notice/save', {
        ...(notice ? { id: notice.id } : {}),
        title: title.trim(),
        content,
        img_url: imgUrl.trim() || null,
        tags,
        show,
        publish_at: at,
      });
      fb.success(at ? `公告将在 ${publishAt.replace('T', ' ')} 发布` : notice ? '公告已保存' : '公告已发布');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open title={notice ? '编辑公告' : '添加公告'} subtitle={notice ? `#${notice.id}` : undefined} onClose={onClose} width={760}
      footer={<><Button variant="ghost" onClick={onClose}>取消</Button><Button variant="primary" loading={busy} onClick={submit}>{notice ? '保存' : '发布'}</Button></>}
    >
      <form className="form-grid" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="标题" required full>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="请输入公告标题" autoFocus />
        </Field>
        <Field label="公告内容" required full group>
          <MarkdownEditor label="公告内容" value={content} onChange={setContent} placeholder="支持 Markdown，例如 **加粗**、[链接](https://…)" />
        </Field>
        <Field label="背景图片" full hint="可选，填写图片地址（http/https）">
          <Input value={imgUrl} onChange={(e) => setImgUrl(e.target.value)} placeholder="https://example.com/banner.jpg" />
        </Field>
        <Field label="标签" full group hint="输入后按回车添加">
          <TagInput value={tags} onChange={setTags} placeholder="例如：维护、活动" />
        </Field>
        <div className="field field-switch"><Switch checked={show} onChange={setShow} label="在用户端显示" /></div>
        <div className="field field-full">
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <Switch checked={later} onChange={setLater} label="定时发布" />
            {later && <Input type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} aria-label="发布时间" style={{ width: 220 }} />}
          </div>
          <span className="field-hint">{later ? '到这个时间用户端才看得到，弹窗公告也是到点才弹。' : '保存后立即对用户可见。'}</span>
        </div>
        {error && <div className="form-error field-full" role="alert">{error}</div>}
      </form>
    </Drawer>
  );
}

export default function NoticesPage() {
  const fb = useFeedback();
  const { data, loading, reload, setData } = useAsync((signal) => api.get<{ data: Notice[] }>('/notice/fetch', { signal }).then((r) => r.data), []);
  const notices = useMemo(() => data ?? [], [data]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'shown' | 'hidden'>('all');
  const [editing, setEditing] = useState<Notice | 'new' | null>(null);
  const [sorting, setSorting] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);

  const rows = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return notices.filter((n) => {
      if (filter === 'shown' && !n.show) return false;
      if (filter === 'hidden' && n.show) return false;
      return !kw || n.title.toLowerCase().includes(kw) || (n.tags ?? []).some((t) => t.toLowerCase().includes(kw));
    });
  }, [notices, q, filter]);

  const toggleShow = async (n: Notice) => {
    // notice/show 是「切换」接口，先乐观更新再以服务器为准
    setData(notices.map((x) => (x.id === n.id ? { ...x, show: !x.show } : x)));
    try {
      await api.post('/notice/show', { id: n.id });
      fb.success(n.show ? '已隐藏' : '已显示');
    } catch (e) {
      fb.error(e);
    }
    reload();
  };

  const drop = async (n: Notice) => {
    const ok = await fb.confirm({ title: `删除公告「${n.title}」？`, description: '删除后无法恢复。', confirmText: '删除', danger: true });
    if (!ok) return;
    try {
      await api.post('/notice/drop', { id: n.id });
      fb.success('已删除');
      reload();
    } catch (e) {
      fb.error(e);
    }
  };

  const shownCount = notices.filter((n) => n.show).length;

  return (
    <>
      <PageHeader
        title="公告管理"
        description="公告会显示在用户端首页，按排序从上到下展示。"
        actions={<>
          <Button icon={<ArrowUpDown size={16} />} onClick={() => setSorting(true)} disabled={notices.length < 2}>调整顺序</Button>
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing('new')}>添加公告</Button>
        </>}
      />
      {sorting ? (
        <SortList
          title="调整公告顺序"
          items={notices}
          rowKey={(n) => n.id}
          render={(n) => <><span className="cell-main">{n.title}</span>{!n.show && <Badge>已隐藏</Badge>}</>}
          onClose={() => setSorting(false)}
          onSave={async (list) => {
            try {
              await api.post('/notice/sort', { ids: list.map((n) => n.id) });
              fb.success('排序已保存');
              setSorting(false);
              reload();
            } catch (e) {
              fb.error(e);
            }
          }}
        />
      ) : (
        <Card padded={false}>
          <div className="toolbar">
            <div className="search">
              <Search size={15} />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索标题或标签" />
            </div>
            <Segmented size="sm" value={filter} onChange={setFilter} options={[{ value: 'all', label: `全部 ${notices.length}` }, { value: 'shown', label: `显示中 ${shownCount}` }, { value: 'hidden', label: `已隐藏 ${notices.length - shownCount}` }]} />
          </div>
          {loading && !data ? <Spinner /> : rows.length === 0 ? (
            <Empty title={q || filter !== 'all' ? '没有匹配的公告' : '还没有公告'} icon={<Megaphone size={22} />} action={!q && filter === 'all' ? <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing('new')}>添加第一条公告</Button> : undefined} />
          ) : (
            <ul className="notice-list">
              {rows.map((n) => (
                <li key={n.id} className={n.show ? '' : 'is-muted'}>
                  <div className="notice-thumb" style={n.img_url ? { backgroundImage: `url("${encodeURI(n.img_url)}")` } : undefined}>
                    {!n.img_url && <Megaphone size={20} />}
                  </div>
                  <div className="notice-main">
                    <button type="button" className="notice-title" onClick={() => setPreview(preview === n.id ? null : n.id)} aria-expanded={preview === n.id}>
                      {n.title}
                    </button>
                    <div className="notice-meta">
                      <span>#{n.id}</span>
                      <span>{formatDate(n.created_at)}</span>
                      {!!n.publish_at && n.publish_at > Date.now() / 1000 && <span className="row notice-scheduled" style={{ gap: 4 }}><CalendarClock size={12} />{formatDate(n.publish_at)} 发布</span>}
                      {n.img_url && <span className="row" style={{ gap: 4 }}><ImageIcon size={12} />有背景图</span>}
                      {(n.tags ?? []).map((t) => <span key={t} className="tag-chip">{t}</span>)}
                    </div>
                    {preview === n.id && <MarkdownView source={n.content} className="notice-preview" />}
                  </div>
                  <div className="notice-actions">
                    <span className="row small muted" style={{ gap: 8 }}>
                      {n.show ? <Eye size={14} /> : <EyeOff size={14} />}
                      <Switch checked={!!n.show} onChange={() => toggleShow(n)} label={<span className="sr-only">{n.title} 显示</span>} />
                    </span>
                    <Button size="sm" variant="ghost" icon={<Pencil size={14} />} onClick={() => setEditing(n)}>编辑</Button>
                    <Menu items={[{ label: '删除', icon: <Trash2 size={15} />, danger: true, onClick: () => drop(n) }]} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {editing && (
        <NoticeForm
          notice={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }}
        />
      )}
    </>
  );
}
