import { useEffect, useRef, useState } from 'react';
import { coreGet, corePost } from '@/lib/api/http';
import { Button } from '@/components/os-kit';
import { capturePersonalSourceScope } from '@/lib/demo/demoSourceGuard';
import { useNavStore } from '@/lib/store/navStore';

type Result =
  | { status: 'idle' | 'queued' | 'running' }
  | { status: 'rejected' | 'failed'; reason?: string }
  | { status: 'draft'; body: string; reason: string };

const STATUSES = ['idle', 'queued', 'running', 'rejected', 'draft', 'failed'] as const;

export function LabReview({ mailId, company, identity }: { mailId: string; company: string; identity: string }) {
  const [result, setResult] = useState<Result>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const start = useRef<() => void>(() => {});
  useEffect(() => {
    const path = '/v3/mail/messages/' + encodeURIComponent(mailId) + '/lab-draft';
    const current = capturePersonalSourceScope(identity);
    let active = true;
    let busy = false;
    let timer: ReturnType<typeof setTimeout>;
    const valid = () => active && current() && useNavStore.getState().activeCompanyId === company;
    async function read(create = false) {
      if (!valid() || busy) return;
      busy = true;
      if (create) setResult(undefined);
      try {
        const data = create
          ? await corePost(path, { company_id: company }, { throwAuthErrors: true })
          : await coreGet(path + '?company_id=' + encodeURIComponent(company), { throwAuthErrors: true, dedupeScope: identity });
        if (!valid()) return;
        if (data?.mail_id !== mailId || data.company_id !== company ||
            !STATUSES.includes(data.status) ||
            (create && data.status === 'idle') ||
            (data.status === 'draft' && !(data.requires_human_review === true && typeof data.body === 'string' && data.body.trim() &&
              typeof data.reason === 'string' && data.reason.trim()))) throw new Error();
        setResult(data);
        if (data.status === 'queued' || data.status === 'running') timer = setTimeout(() => void read(), 3000);
      } catch {
        if (valid()) { setResult(undefined); setFailed(true); }
      } finally { busy = false; }
    }
    start.current = () => void read(true);
    void read();
    return () => { active = false; clearTimeout(timer); };
  }, [mailId, company, identity, attempt]);

  return <section aria-label="MÔRA Lab" aria-live="polite" className="my-4" data-testid="post-lab-review">
    {failed ? <><p>Status nicht verfügbar.</p><Button size="sm" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Status erneut prüfen</Button></>
      : !result ? 'Lab-Status wird geprüft …'
      : result.status === 'idle' ? <Button size="sm" onClick={() => start.current()}>Entwurf im MÔRA Lab anfordern</Button>
      : result.status === 'draft' ? <><strong>Entwurf zur Prüfung</strong><p className="os-mail__pane-body">{result.body}</p><strong>Begründung</strong><p>{result.reason}</p></>
      : result.status === 'rejected' ? <>MÔRA hat den Entwurf verworfen.{result.reason ? <p>{result.reason}</p> : null}</>
      : result.status === 'failed' ? <>{result.reason?.trim() || 'Der Entwurf konnte nicht erstellt werden.'}<div className="mt-2"><Button size="sm" onClick={() => { setAttempt(n => n + 1); }}>Status erneut prüfen</Button></div></>
      : 'MÔRA bereitet den Entwurf vor …'}
    <p className="mt-2 text-sm">Nur zur Prüfung. Kein Versand.</p>
  </section>;
}
