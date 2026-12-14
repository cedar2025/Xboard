import { useState } from 'react';
import { Modal, useFeedback } from '../../components/feedback';
import { Button, Field, Input, Textarea } from '../../components/ui';
import { api } from '../../lib/api';

const VARS = ['{{app.name}}', '{{app.url}}', '{{now}}', '{{user.email}}', '{{user.uuid}}', '{{user.plan_name}}', '{{user.expired_at}}', '{{user.transfer_enable}}', '{{user.transfer_used}}', '{{user.transfer_left}}'];

export function SendMailModal({ scopeText, body, onClose, defaultSubject = '', defaultContent = '' }: { scopeText: string; body: Record<string, unknown>; onClose: () => void; defaultSubject?: string; defaultContent?: string }) {
  const fb = useFeedback();
  const [subject, setSubject] = useState(defaultSubject);
  const [content, setContent] = useState(defaultContent);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!subject.trim() || !content.trim()) {
      fb.error('请填写主题和内容');
      return;
    }
    const ok = await fb.confirm({ title: '确认发送？', description: <>邮件将发送给<b>{scopeText}</b>，发出后无法撤回。</>, confirmText: '发送' });
    if (!ok) return;
    setBusy(true);
    try {
      await api.post('/user/sendMail', { ...body, subject, content });
      fb.success('邮件已加入发送队列');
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
          <Button variant="primary" loading={busy} onClick={send}>发送</Button>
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
      </div>
    </Modal>
  );
}
