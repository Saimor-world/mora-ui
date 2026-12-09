import { captureOpenPostOriginal } from '@/apps/chat/openPostOriginal';
import { useDemoStore } from '@/lib/demo/demoStore';
import { useMailDraftStore } from '@/lib/mail/mailDraft';
import type { MoraWorkspaceIntent } from '@/lib/os/openMoraWorkspace';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { useNavStore } from '@/lib/store/navStore';
import { usePaneStore } from '@/lib/store/paneStore';
import { useSessionStore } from '@/lib/store/sessionStore';

function launch(id: string): MoraWorkspaceIntent {
    return {
        version: 1, requestId: id, source: 'mail', sourcePaneId: 'os-post',
        identityKey: 'fixture', requestedCompanyId: 'a', createdAt: 0,
        references: [{ type: 'mail', scope: 'user', id }],
        mailReply: { messageId: 'provider-' + id, to: 'same@example.invalid', subject: 'Termin' },
    };
}

beforeEach(() => {
    useSessionStore.setState({ user: { id: 'me', tenant_id: 'tenant', active_company_id: 'a' } as never, sessionGeneration: 1 });
    useNavStore.setState({ activeCompanyId: 'a' });
    useDemoStore.getState().setDemoCompany(null);
    useOsShellStore.setState({ activeFeatureId: 'today', postOpenId: null });
    usePaneStore.setState({ panes: [], activePaneId: null });
    usePaneStore.getState().openPane({ id: 'chat-main', type: 'chat', title: 'MÔRA', size: { width: 900, height: 720 } });
});

test.each(['first', 'second'])('reopens the exact original for twin mail %s, not its provider reply ID', id => {
    const drafts = useMailDraftStore.getState().drafts;
    const action = captureOpenPostOriginal(launch(id), 'chat-main');
    expect(useOsShellStore.getState().postOpenId).toBeNull();
    expect(action).not.toBeNull();
    action?.();
    expect(useOsShellStore.getState()).toMatchObject({ activeFeatureId: 'post', postOpenId: id });
    expect(usePaneStore.getState().getPane('chat-main')?.minimized).toBe(true);
    expect(useMailDraftStore.getState().drafts).toBe(drafts);
});

test('rejects missing or ambiguous references and legacy mail launches', () => {
    const base = launch('first');
    expect(captureOpenPostOriginal({ ...base, references: [] }, 'chat-main')).toBeNull();
    expect(captureOpenPostOriginal({ ...base, references: [...base.references, ...launch('second').references] }, 'chat-main')).toBeNull();
    expect(captureOpenPostOriginal({ ...base, sourcePaneId: 'mail-main' }, 'chat-main')).toBeNull();
});

test.each(['company', 'account', 'demo-roundtrip'])('does not open a stale source after a %s change', changed => {
    const action = captureOpenPostOriginal(launch('first'), 'chat-main');
    expect(action).not.toBeNull();
    if (changed === 'company') useNavStore.setState({ activeCompanyId: 'b' });
    if (changed === 'account') useSessionStore.setState({ sessionGeneration: 2 });
    if (changed === 'demo-roundtrip') {
        useDemoStore.getState().setDemoCompany('company-local-demo');
        useDemoStore.getState().setDemoCompany(null);
    }
    action?.();
    expect(useOsShellStore.getState()).toMatchObject({ activeFeatureId: 'today', postOpenId: null });
    expect(usePaneStore.getState().getPane('chat-main')?.minimized).toBeFalsy();
});
