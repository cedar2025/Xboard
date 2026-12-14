import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowDown, ArrowUp, ArrowUpDown, Copy, Eye, EyeOff, Network, Pencil, Plus, Power, PowerOff, RefreshCw,
  RotateCcw, Search, Server, Trash2, Users, X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { formatBytes, percent } from '../../lib/format';
import { useGroups } from '../../lib/catalog';
import { NODE_TYPES, type Machine, type ServerNode } from '../../lib/types';
import { NodeForm } from './nodeForm/NodeForm';
import { DataTable, type Column } from '../../components/DataTable';
import { Badge, Button, Card, Empty, Field, Input, Menu, PageHeader, Progress, Segmented, Select, Switch, type Tone } from '../../components/ui';
import { Modal, useFeedback } from '../../components/feedback';

const STATUS: Record<0 | 1 | 2, { label: string; tone: Tone; desc: string }> = {
  2: { label: '正常', tone: 'success', desc: '节点在线并在按时上报' },
  1: { label: '未上报', tone: 'warning', desc: '节点在线，但最近没有推送用户流量' },
  0: { label: '离线', tone: 'danger', desc: '最近没有收到节点心跳' },
};

export function nodeType(type: string) {
  return NODE_TYPES.find((t) => t.value === type) ?? { value: type, label: type, color: '#888' };
}


function TypeTag({ type }: { type: string }) {
  const t = nodeType(type);
  return (
    <span className="type-tag" style={{ ['--type-color' as string]: t.color }}>
      <span className="type-dot" />
      {t.label}
    </span>
  );
}

function BindMachineModal({ ids, machines, onClose, onDone }: { ids: number[]; machines: Machine[]; onClose: () => void; onDone: () => void }) {
  const fb = useFeedback();
  const [machineId, setMachineId] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await api.post('/server/manage/batchUpdate', { ids, machine_id: machineId ? Number(machineId) : null });
      fb.success(machineId ? '已绑定' : '已解除绑定');
      onDone();
    } catch (e) {
      fb.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open title="绑定到服务器" subtitle={`已选 ${ids.length} 个节点`} onClose={onClose} width={440}
      footer={<><Button variant="ghost" onClick={onClose}>取消</Button><Button variant="primary" loading={busy} onClick={submit}>确定</Button></>}
    >
      <Field label="服务器" hint="绑定后由该服务器上的节点程序统一管理这些节点">
        <Select value={machineId} onChange={(e) => setMachineId(e.target.value)}>
          <option value="">不绑定（单独对接）</option>
          {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </Select>
      </Field>
    </Modal>
  );
}

function SortPanel({ nodes, onClose, onSaved }: { nodes: ServerNode[]; onClose: () => void; onSaved: () => void }) {
  const fb = useFeedback();
  const [list, setList] = useState(nodes);
  const [busy, setBusy] = useState(false);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    setList(next);
  };
  const save = async () => {
    setBusy(true);
    try {
      // 与旧后台一致：按当前顺序从 1 开始编号
      await api.post('/server/manage/sort', list.map((n, i) => ({ id: n.id, order: i + 1 })));
      fb.success('排序已保存');
      onSaved();
    } catch (e) {
      fb.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="调整节点顺序" extra={<><Button variant="ghost" onClick={onClose}>取消</Button><Button variant="primary" loading={busy} onClick={save}>保存排序</Button></>} padded={false}>
      <ol className="sort-list">
        {list.map((n, i) => (
          <li key={n.id}>
            <span className="sort-index">{i + 1}</span>
            <TypeTag type={n.type} />
            <span className="cell-main">{n.name}</span>
            <span className="toolbar-spacer" />
            <Button size="sm" variant="ghost" icon={<ArrowUp size={14} />} disabled={i === 0} onClick={() => move(i, -1)} aria-label="上移" />
            <Button size="sm" variant="ghost" icon={<ArrowDown size={14} />} disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label="下移" />
          </li>
        ))}
      </ol>
    </Card>
  );
}

export default function NodesPage() {
  const fb = useFeedback();
  const groups = useGroups();
  const { data, loading, reload, setData } = useAsync((signal) => api.get<{ data: ServerNode[] }>('/server/manage/getNodes', { signal }).then((r) => r.data), []);
  const machines = useAsync((signal) => api.get<{ data: Machine[] }>('/server/machine/fetch', { signal }).then((r) => r.data), []);
  const [sp] = useSearchParams();
  const [q, setQ] = useState(() => sp.get('q') ?? '');
  const [type, setType] = useState('');
  const [group, setGroup] = useState('');
  const [status, setStatus] = useState<'all' | '2' | '1' | '0'>('all');
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [sorting, setSorting] = useState(false);
  const [binding, setBinding] = useState<number[] | null>(null);
  const [editing, setEditing] = useState<ServerNode | 'new' | null>(null);

  const nodes = useMemo(() => data ?? [], [data]);
  const counts = useMemo(() => {
    const c = { all: nodes.length, '2': 0, '1': 0, '0': 0 } as Record<string, number>;
    nodes.forEach((n) => c[String(n.available_status)]++);
    return c;
  }, [nodes]);
  const rows = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return nodes.filter((n) =>
      (!type || n.type === type) &&
      (!group || (n.group_ids ?? []).map(String).includes(group)) &&
      (status === 'all' || String(n.available_status) === status) &&
      (!kw || n.name.toLowerCase().includes(kw) || n.host.toLowerCase().includes(kw) || String(n.id) === kw || (n.code ?? '').toLowerCase() === kw || (n.tags ?? []).some((t) => t.toLowerCase().includes(kw))),
    );
  }, [nodes, q, type, group, status]);
  const usedTypes = useMemo(() => NODE_TYPES.filter((t) => nodes.some((n) => n.type === t.value)), [nodes]);
  const machineName = (id: number | null) => (id ? machines.data?.find((m) => m.id === id)?.name ?? `#${id}` : null);
  const filtered = Boolean(q || type || group || status !== 'all');
  const ids = [...selected].map(Number);

  const patch = (id: number, p: Partial<ServerNode>) => setData((d) => d?.map((n) => (n.id === id ? { ...n, ...p } : n)) ?? d);

  const toggle = async (n: ServerNode, field: 'show' | 'enabled', v: boolean) => {
    patch(n.id, { [field]: field === 'show' ? Number(v) : v });
    try {
      await api.post('/server/manage/update', { id: n.id, [field]: field === 'show' ? (v ? 1 : 0) : v });
    } catch (e) {
      patch(n.id, { [field]: n[field] });
      fb.error(e);
    }
  };

  const run = async (path: string, body: unknown, ok: string) => {
    try {
      await api.post(path, body);
      fb.success(ok);
      setSelected(new Set());
      reload();
    } catch (e) {
      fb.error(e);
    }
  };

  const confirmRun = async (title: string, description: string, path: string, body: unknown, ok: string, confirmText: string) => {
    if (await fb.confirm({ title, description, confirmText, danger: true })) await run(path, body, ok);
  };

  const columns: Column<ServerNode>[] = [
    {
      key: 'name',
      title: '节点',
      primary: true,
      render: (n) => {
        const st = STATUS[n.available_status] ?? STATUS[0];
        return (
          <div className="node-cell">
            <span className={`status-dot status-${st.tone}`} title={`${st.label}：${st.desc}`} />
            <div className="stack" style={{ gap: 3, minWidth: 0 }}>
              <span className="cell-main">{n.name}</span>
              <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <TypeTag type={n.type} />
                <span className="cell-sub">
                  ID {n.parent_id ? `${n.parent_id} → ${n.id}` : n.id}{n.code ? ` · ${n.code}` : ''}
                </span>
              </span>
            </div>
          </div>
        );
      },
    },
    {
      key: 'host',
      title: '地址',
      hideOnMobile: true,
      render: (n) => (
        <div className="stack" style={{ gap: 2 }}>
          <code className="small">{n.host}:{n.port}</code>
          {machineName(n.machine_id) ? <span className="cell-sub"><Server size={11} /> {machineName(n.machine_id)}</span> : null}
        </div>
      ),
    },
    {
      key: 'online',
      title: '在线',
      align: 'right',
      render: (n) => (
        <span className="row num" style={{ gap: 4, justifyContent: 'flex-end' }} title={n.online_conn ? `连接数 ${n.online_conn}` : undefined}>
          <Users size={13} className="muted" />{Number(n.online ?? 0)}
        </span>
      ),
    },
    {
      key: 'traffic',
      title: '已用流量',
      width: 170,
      hideOnMobile: true,
      render: (n) => {
        const used = (n.u ?? 0) + (n.d ?? 0);
        if (!n.transfer_enable) return <span className="num">{formatBytes(used)}</span>;
        return (
          <div className="stack" style={{ gap: 4 }}>
            <span className="num small nowrap">{formatBytes(used, 1)} / {formatBytes(n.transfer_enable, 0)}</span>
            <Progress value={percent(used, n.transfer_enable)} />
          </div>
        );
      },
    },
    { key: 'rate', title: '倍率', align: 'right', render: (n) => <Badge tone={Number(n.rate) > 1 ? 'warning' : Number(n.rate) < 1 ? 'info' : 'neutral'}>{Number(n.rate)}×</Badge> },
    {
      key: 'groups',
      title: '权限组',
      hideOnMobile: true,
      render: (n) => (n.groups?.length ? (
        <div className="price-tags">{n.groups.map((g) => <span className="price-tag" key={g.id}>{g.name}</span>)}</div>
      ) : <span className="muted small">未分组</span>),
    },
    {
      key: 'show',
      title: '显示',
      render: (n) => <span onClick={(e) => e.stopPropagation()}><Switch checked={Boolean(Number(n.show))} onChange={(v) => toggle(n, 'show', v)} label={<span className="sr-only">{`${n.name} 显示`}</span>} /></span>,
    },
    {
      key: 'enabled',
      title: '启用',
      render: (n) => <span onClick={(e) => e.stopPropagation()}><Switch checked={Boolean(n.enabled)} onChange={(v) => toggle(n, 'enabled', v)} label={<span className="sr-only">{`${n.name} 启用`}</span>} /></span>,
    },
    {
      key: 'actions',
      title: '',
      sticky: true,
      render: (n) => (
        <Menu items={[
          { label: '编辑', icon: <Pencil size={15} />, onClick: () => setEditing(n) },
          { label: '复制节点', icon: <Copy size={15} />, onClick: () => run('/server/manage/copy', { id: n.id }, '已复制，副本默认隐藏') },
          { label: '绑定到服务器', icon: <Server size={15} />, onClick: () => setBinding([n.id]) },
          { label: '重置流量', icon: <RotateCcw size={15} />, onClick: () => confirmRun(`重置「${n.name}」的流量？`, '节点的上下行统计清零，不影响用户流量。', '/server/manage/resetTraffic', { id: n.id }, '流量已重置', '重置') },
          { divider: true, label: '' },
          { label: '删除', icon: <Trash2 size={15} />, danger: true, onClick: () => confirmRun(`删除节点「${n.name}」？`, '删除后用户订阅里不再出现该节点，无法恢复。', '/server/manage/drop', { id: n.id }, '已删除', '删除') },
        ]} />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="节点管理"
        description="查看节点状态、控制显示与启用，批量操作。点一行可编辑。"
        actions={<>
          <Button icon={<RefreshCw size={16} />} onClick={reload}>刷新</Button>
          <Button icon={<ArrowUpDown size={16} />} onClick={() => setSorting(true)} disabled={!nodes.length || sorting}>调整顺序</Button>
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing('new')}>添加节点</Button>
        </>}
      />
      <div className="kpi-strip">
        <button type="button" className={`kpi-mini${status === 'all' ? ' is-active' : ''}`} onClick={() => setStatus('all')}><span>全部节点</span><b>{counts.all}</b></button>
        {(['2', '1', '0'] as const).map((k) => (
          <button type="button" key={k} className={`kpi-mini tone-${STATUS[Number(k) as 0 | 1 | 2].tone}${status === k ? ' is-active' : ''}`} onClick={() => setStatus(status === k ? 'all' : k)}>
            <span><span className={`status-dot status-${STATUS[Number(k) as 0 | 1 | 2].tone}`} />{STATUS[Number(k) as 0 | 1 | 2].label}</span><b>{counts[k]}</b>
          </button>
        ))}
        <div className="kpi-mini"><span>在线用户</span><b>{nodes.reduce((s, n) => s + Number(n.online ?? 0), 0)}</b></div>
      </div>
      {sorting ? (
        <SortPanel nodes={nodes} onClose={() => setSorting(false)} onSaved={() => { setSorting(false); reload(); }} />
      ) : (
        <Card padded={false}>
          <div className="toolbar">
            <div className="search">
              <Search size={15} />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="名称、地址、ID 或标签" />
            </div>
            <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="协议类型" style={{ width: 150 }}>
              <option value="">全部协议</option>
              {usedTypes.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
            <Select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="权限组" style={{ width: 150 }}>
              <option value="">全部权限组</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </Select>
            {/* 手机上和顶部的状态卡片重复，只留卡片 */}
            <span className="hide-mobile"><Segmented size="sm" value={status} onChange={setStatus} options={[{ value: 'all', label: '全部' }, { value: '2', label: '正常' }, { value: '1', label: '未上报' }, { value: '0', label: '离线' }]} /></span>
            {filtered && <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => { setQ(''); setType(''); setGroup(''); setStatus('all'); }}>清除筛选</Button>}
            <span className="toolbar-spacer" />
            <span className="muted small">{filtered ? `${rows.length} / ${nodes.length}` : `共 ${nodes.length}`} 个</span>
          </div>
          {ids.length > 0 && (
            <div className="bulk-bar">
              <span>已选 <b>{ids.length}</b> 个节点</span>
              <Button size="sm" icon={<Eye size={14} />} onClick={() => run('/server/manage/batchUpdate', { ids, show: 1 }, '已设为显示')}>显示</Button>
              <Button size="sm" icon={<EyeOff size={14} />} onClick={() => run('/server/manage/batchUpdate', { ids, show: 0 }, '已设为隐藏')}>隐藏</Button>
              <Button size="sm" icon={<Power size={14} />} onClick={() => run('/server/manage/batchUpdate', { ids, enabled: true }, '已启用')}>启用</Button>
              <Button size="sm" icon={<PowerOff size={14} />} onClick={() => run('/server/manage/batchUpdate', { ids, enabled: false }, '已停用')}>停用</Button>
              <Button size="sm" icon={<Server size={14} />} onClick={() => setBinding(ids)}>绑定服务器</Button>
              <Button size="sm" icon={<RotateCcw size={14} />} onClick={() => confirmRun(`重置 ${ids.length} 个节点的流量？`, '这些节点的上下行统计清零，不影响用户流量。', '/server/manage/batchResetTraffic', { ids }, '流量已重置', '重置')}>重置流量</Button>
              <Button size="sm" variant="danger-ghost" icon={<Trash2 size={14} />} onClick={() => confirmRun(`删除 ${ids.length} 个节点？`, '删除后无法恢复。', '/server/manage/batchDelete', { ids }, '已删除', '删除')}>删除</Button>
              <span className="toolbar-spacer" />
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>取消选择</Button>
            </div>
          )}
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(n) => n.id}
            loading={loading}
            selectable
            selected={selected}
            onSelectedChange={setSelected}
            onRowClick={setEditing}
            rowClassName={(n) => (!n.enabled ? 'is-muted' : undefined)}
            empty={<Empty title={filtered ? '没有符合条件的节点' : '还没有节点'} description={filtered ? undefined : '点右上角「添加节点」开始'} icon={<Network size={22} />} />}
          />
        </Card>
      )}
      {editing && (
        <NodeForm
          node={editing === 'new' ? null : editing}
          nodes={nodes}
          machines={machines.data ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }}
        />
      )}
      {binding && (
        <BindMachineModal ids={binding} machines={machines.data ?? []} onClose={() => setBinding(null)} onDone={() => { setBinding(null); setSelected(new Set()); reload(); }} />
      )}
    </>
  );
}
