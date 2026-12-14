import { useState } from 'react';
import { Modal, useFeedback } from '../../components/feedback';
import { Button, Field, Input, Select, Switch } from '../../components/ui';
import { api } from '../../lib/api';
import type { Plan } from '../../lib/types';

export type BatchAction = 'extend' | 'add_traffic' | 'set_plan' | 'unban';

const TITLES: Record<BatchAction, string> = {
  extend: '批量延长到期',
  add_traffic: '批量增加流量',
  set_plan: '批量更换套餐',
  unban: '批量解除封禁',
};

/** 用户批量修改：范围（已选/筛选结果/全部）由用户列表传入，与发邮件、封禁一致 */
export function BatchUpdateModal({ action, scopeText, body, plans, onClose, onDone }: {
  action: BatchAction; scopeText: string; body: Record<string, unknown>; plans: Plan[]; onClose: () => void; onDone: () => void;
}) {
  const fb = useFeedback();
  const [days, setDays] = useState('3');
  const [includeExpired, setIncludeExpired] = useState(false);
  const [gb, setGb] = useState('10');
  const [planId, setPlanId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const describe = () => {
    if (action === 'extend') return <>到期时间延后 <b>{days} 天</b>{includeExpired ? '（已过期的从今天起算）' : '（只延长还没过期的用户）'}</>;
    if (action === 'add_traffic') return <>总流量增加 <b>{gb} GB</b></>;
    if (action === 'set_plan') return <>套餐改为 <b>{plans.find((p) => String(p.id) === planId)?.name}</b>，权限组跟随套餐</>;
    return <>已封禁的用户恢复正常</>;
  };

  const submit = async () => {
    setError('');
    const payload: Record<string, unknown> = { ...body, action };
    if (action === 'extend') {
      const n = Number(days);
      if (!Number.isInteger(n) || n < 1 || n > 3650) return setError('天数需为 1–3650 的整数');
      payload.days = n;
      payload.include_expired = includeExpired;
    }
    if (action === 'add_traffic') {
      const n = Number(gb);
      if (!(n > 0) || n > 100000) return setError('流量需大于 0、不超过 100000 GB');
      payload.traffic_gb = n;
    }
    if (action === 'set_plan') {
      if (!planId) return setError('请选择套餐');
      payload.plan_id = Number(planId);
    }
    const ok = await fb.confirm({
      title: `确认${TITLES[action].replace('批量', '')}？`,
      description: <>将对<b>{scopeText}</b>执行：{describe()}。操作会写入操作日志，没有一键撤销。</>,
      confirmText: '确认执行',
      typeToConfirm: body.scope === 'all' ? '全部用户' : undefined,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await api.post<{ data: { matched: number; updated: number } }>('/user/batchUpdate', payload);
      const { matched, updated } = res.data;
      fb.success(matched === 0 ? '没有符合条件的用户，未做修改' : `已修改 ${updated} 个用户`);
      onDone();
    } catch (e) {
      fb.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={TITLES[action]} subtitle={`范围：${scopeText}`} onClose={onClose} width={480}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>取消</Button>
          <Button variant="primary" loading={busy} onClick={submit}>执行</Button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {action === 'extend' && (
          <>
            <Field label="延长天数" required hint="常用于节点故障补偿、活动赠送。长期有效（无到期时间）的用户不受影响。">
              <Input type="number" inputMode="numeric" min={1} value={days} onChange={(e) => setDays(e.target.value)} suffix="天" />
            </Field>
            <div className="chips">
              {[1, 3, 7, 30].map((d) => <button key={d} type="button" className="chip-btn" onClick={() => setDays(String(d))}>{d} 天</button>)}
            </div>
            <Switch checked={includeExpired} onChange={setIncludeExpired} label="已过期的用户也延长（从今天起算）" />
          </>
        )}
        {action === 'add_traffic' && (
          <>
            <Field label="增加流量" required hint="加在当前总流量上，不影响已用流量。">
              <Input type="number" inputMode="decimal" min={0} value={gb} onChange={(e) => setGb(e.target.value)} suffix="GB" />
            </Field>
            <div className="chips">
              {[10, 50, 100, 500].map((d) => <button key={d} type="button" className="chip-btn" onClick={() => setGb(String(d))}>{d} GB</button>)}
            </div>
          </>
        )}
        {action === 'set_plan' && (
          <Field label="新套餐" required hint="只改套餐和权限组，到期时间和流量保持不变，与单个编辑用户时一致。">
            <Select value={planId} onChange={(e) => setPlanId(e.target.value)}>
              <option value="">请选择</option>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
        )}
        {action === 'unban' && <p className="muted" style={{ margin: 0 }}>只处理范围内已封禁的用户，正常用户不受影响。解封后用户需要重新登录。</p>}
        {error && <div className="form-error" role="alert">{error}</div>}
      </div>
    </Modal>
  );
}
