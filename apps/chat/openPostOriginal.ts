import { capturePersonalSourceScope } from '@/lib/demo/demoSourceGuard';
import type { MoraWorkspaceIntent } from '@/lib/os/openMoraWorkspace';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { useNavStore } from '@/lib/store/navStore';
import { usePaneStore } from '@/lib/store/paneStore';

/** An explicit, local navigation action for this exact Post launch, not a model action. */
export function captureOpenPostOriginal(intent: MoraWorkspaceIntent, paneId: string): (() => void) | null {
    if (intent.source !== 'mail' || intent.sourcePaneId !== 'os-post' || !intent.mailReply) return null;
    const sources = intent.references.filter(ref => ref.type === 'mail' && ref.scope === 'user');
    if (sources.length !== 1 || !sources[0].id) return null;
    const mailId = sources[0].id;
    const companyId = intent.requestedCompanyId;
    const stillInPersonalScope = capturePersonalSourceScope();
    const inScope = () => stillInPersonalScope() && (useNavStore.getState().activeCompanyId ?? null) === companyId;
    if (!inScope()) return null;

    return () => {
        if (!inScope()) return;
        const shell = useOsShellStore.getState();
        shell.setPostOpenId(mailId);
        shell.setActiveFeature('post');
        usePaneStore.getState().minimizePane(paneId);
    };
}
