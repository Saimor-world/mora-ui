import { universeNavigationScope, useUniverseFocus } from '@/lib/lea/universeFocus';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useDemoStore } from '@/lib/demo/demoStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';

const previous = useSessionStore.getState();
const previousDemo = useDemoStore.getState().demoCompanyId;
const previousRole = useOsShellStore.getState().rolePreview;
beforeEach(() => {
  useSessionStore.setState({ user: { id: 'user-a', tenant_id: 'tenant-a', active_company_id: 'company-a' } as never, sessionGeneration: 1 });
  useDemoStore.setState({ demoCompanyId: null });
  useOsShellStore.setState({ rolePreview: 'owner' });
  useUniverseFocus.setState({ target: null });
});
afterEach(() => {
  useSessionStore.setState({ user: previous.user, sessionGeneration: previous.sessionGeneration });
  useDemoStore.setState({ demoCompanyId: previousDemo });
  useOsShellStore.setState({ rolePreview: previousRole });
  useUniverseFocus.setState({ target: null });
});
const queue = () => {
  const target = { planetId: 'dept-a', taskId: 'task-a', from: 'post' as const, scopeKey: universeNavigationScope() };
  useUniverseFocus.getState().show(target);
  return target;
};

it('consumes the exact target in its originating scope once', () => {
  expect(useUniverseFocus.getState().take()).toBeNull();
  const target = queue();
  expect(useUniverseFocus.getState().take()).toEqual(target);
  expect(useUniverseFocus.getState().take()).toBeNull();
});
it('discards the target after a new session, demo switch or role preview change', () => {
  queue();
  useSessionStore.setState({ sessionGeneration: 2 });
  expect(useUniverseFocus.getState().take()).toBeNull();
  queue();
  useDemoStore.setState({ demoCompanyId: 'demo-morgenrot' });
  expect(useUniverseFocus.getState().take()).toBeNull();
  queue();
  useOsShellStore.setState({ rolePreview: 'member' });
  expect(useUniverseFocus.getState().take()).toBeNull();
});

it('discards the queued target after returning from a demo to the same company', () => {
  queue();
  useDemoStore.getState().setDemoCompany('demo-morgenrot');
  useDemoStore.getState().setDemoCompany(null);
  expect(useUniverseFocus.getState().take()).toBeNull();
});
