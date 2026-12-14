import { useState } from 'react';
import { Modal, useFeedback } from '../../components/feedback';
import { Button, Field, Input, Segmented, Textarea } from '../../components/ui';
import { api } from '../../lib/api';
import { toLocalInput } from '../../lib/format';

const VARS = ['{{app.name}}', '{{app.url}}', '{{now}}', '{{user.email}}', '{{user.uuid}}', '{{user.plan_name}}', '{{user.expired_at}}', '{{user.transfer_enable}}', '{{user.transfer_used}}', '{{user.transfer_left}}'];

export function SendMailModal({ scopeText, body, onClose, defaultSubject = '', defaultContent = '' }: { scopeText: string; body: Record<string, unknown>; onClose: () => void; defaultSubject?: string; defaultContent?: string }) {
  const fb = useFeedback();
  const [subject, setSubject] = useState(defaultSubject);
  const [content, setContent] = useState(defaultContent);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'now' | 'later'>('now');
  const [sendAt, setSendAt] = useState(() => toLocalInput(Date.now() + 3600_000));

  const send = async () => {
    if (!subject.trim() || !content.trim()) {
      fb.error('请填写主题和内容');
      return;
    }
    const at = mode === 'later' ? Math.floor(new Date(sendAt).getTime() / 1000) : 0;
    if (mode === 'later' && (!at || at < Date.now() / 1000 + 60)) {
      fb.error('定时发送时间至少要在 1 分钟后');
      return;
    }
    const ok = await fb.confirm(mode === 'later'
      ? { title: '确认定时发送？', description: <>将在 <b>{sendAt.replace('T', ' ')}</b> 发送给<b>{scopeText}</b>。{body.scope === 'filtered' ? '按筛选条件选的人会在发送那一刻重新计算。' : ''}发送前可以在「邮件记录 → 定时群发」里取消。</>, confirmText: '定时发送' }
      : { title: '确认发送？', description: <>邮件将发送给<b>{scopeText}</b>，发出后无法撤回。</>, confirmText: '发送' });
    if (!ok) return;
    setBusy(true);
    try {
      await api.post('/user/sendMail', { ...body, subject, content, ...(mode === 'later' ? { send_at: at, scope_text: scopeText } : {}) });
      fb.success(mode === 'later' ? '已加入定时群发' : '邮件已加入发送队列');
      onClose();
    } catch (e) {
      fb.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title="发送邮件" subtitle={`收件人：${scopeText}`} onClose={onClose} width={640}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>取消</Button>
          <Button variant="primary" loading={busy} onClick={send}>{mode === 'later' ? '定时发送' : '发送'}</Button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Field label="主题" required>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} autoFocus />
        </Field>
        <Field label="内容" required hint="纯文本。可以插入下面的变量，发送时会替换成每个用户自己的值。">
          <Textarea value={content} onChange={(e) => setContent(e.target.value)} style={{ minHeight: 180 }} />
        </Field>
        <div className="chips">
          {VARS.map((v) => (
            <button key={v} type="button" className="chip-btn mono" onClick={() => setContent((c) => c + v)}>{v}</button>
          ))}
        </div>
        <Field label="发送时间" group hint={mode === 'later' ? '到点由定时任务发送，最长可以设到 90 天后。' : undefined}>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <Segmented value={mode} onChange={setMode} options={[{ value: 'now', label: '立即发送' }, { value: 'later', label: '定时发送' }]} />
            {mode === 'later' && <Input type="datetime-local" value={sendAt} min={toLocalInput(Date.now() + 120_000)} onChange={(e) => setSendAt(e.target.value)} aria-label="发送时间" style={{ width: 220 }} />}
          </div>
        </Field>
      </div>
    </Modal>
  );
}
