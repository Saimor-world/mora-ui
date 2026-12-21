import React from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePostInbox, usePostCalendar, useOriginalMail } from '@/features/post/data/usePost';
import { useDailyBriefing } from '@/lib/queries/useDailyBriefing';
import { useDemoStore } from '@/lib/demo/demoStore';
import { useSessionStore } from '@/lib/store/sessionStore';

const coreGet = jest.fn();
jest.mock('@/lib/api/http', () => ({
  ...jest.requireActual('@/lib/api/http'),
  coreGet: (...args: unknown[]) => coreGet(...args),
  isLocalDemoFallback: () => false,
}));

const clients: QueryClient[] = [];
function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  return { client, Wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> };
}
beforeEach(() => {
  coreGet.mockReset();
  useDemoStore.getState().setDemoCompany(null);
  useSessionStore.setState({ user: { id: 'principal-a', tenant_id: 'tenant-a' } as never, sessionGeneration: 1 });
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach(client => client.clear());
  useDemoStore.getState().setDemoCompany(null);
});
const cases = [
  ['inbox', usePostInbox, [{ id: 'private-mail' }]],
  ['calendar', usePostCalendar, [{ id: 'private-event' }]],
  ['briefing', useDailyBriefing, { date: 'Heute', metrics: { unread_mails: 4 } }],
] as const;
describe.each(cases)('%s source identity boundary', (_name, hook, response) => {
  it('discards an old cache request after a demo round trip', async () => {
    coreGet.mockResolvedValue(response);
    const { Wrapper, client } = wrapper();
    const { result } = renderHook(() => hook(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data).toBeTruthy());
    const previous = client.getQueryCache().getAll()[0];
    act(() => {
      useDemoStore.getState().setDemoCompany('demo-morgenrot');
      useDemoStore.getState().setDemoCompany(null);
    });
    await waitFor(() => expect(client.isFetching()).toBe(0));
    coreGet.mockClear();
    await act(async () => { await previous.fetch(); });
    expect(coreGet).not.toHaveBeenCalled();
    if (_name === 'briefing') expect(client.getQueryData(previous.queryKey)).toBeNull();
    else expect(client.getQueryData(previous.queryKey)).toBeUndefined();
  });
});
it('does not request original mail in demo, even on explicit refetch', async () => {
  useDemoStore.getState().setDemoCompany('demo-morgenrot');
  const { Wrapper } = wrapper();
  const { result } = renderHook(() => useOriginalMail('private-mail', true), { wrapper: Wrapper });
  await act(async () => { await result.current.refetch(); });
  expect(coreGet).not.toHaveBeenCalled();
  expect(result.current.data).toBeUndefined();
});
it('discards a late original mail response after a session change', async () => {
  let finish!: (value: unknown) => void;
  coreGet.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockImplementation(() => new Promise(() => {}));
  const { Wrapper, client } = wrapper();
  const { result } = renderHook(() => useOriginalMail('private-mail', true), { wrapper: Wrapper });
  await waitFor(() => expect(coreGet).toHaveBeenCalledTimes(1));
  const previous = client.getQueryCache().getAll()[0];
  act(() => useSessionStore.setState({ user: { id: 'principal-b', tenant_id: 'tenant-a' } as never, sessionGeneration: 2 }));
  await act(async () => { finish({ id: 'private-mail', body_text: 'old principal content' }); });
  await waitFor(() => expect(client.getQueryState(previous.queryKey)?.fetchStatus).toBe('idle'));
  expect(client.getQueryData(previous.queryKey)).toBeUndefined();
  expect(result.current.data).toBeUndefined();
});

it('drops cached inbox rows on a company switch within the same login', async () => {
  const { Wrapper, client } = wrapper();
  const switchTo = (active_company_id: string) => useSessionStore.setState({
    user: { id: 'principal-a', tenant_id: 'tenant-a', active_company_id } as never,
  });
  switchTo('A');
  coreGet.mockResolvedValueOnce([{ id: 'only-A' }]).mockResolvedValue([{ id: 'only-B' }]);
  const { result } = renderHook(() => usePostInbox(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.data).toEqual([{ id: 'only-A' }]));
  act(() => switchTo('B'));
  expect(result.current.data).toBeUndefined();
  await waitFor(() => expect(result.current.data).toEqual([{ id: 'only-B' }]));
  await waitFor(() => expect(JSON.stringify(client.getQueriesData({ queryKey: ['os','post'] }))).not.toContain('only-A'));
  expect(coreGet).toHaveBeenLastCalledWith('/v3/mail/messages?company_id=B', expect.anything());
});

it('verwirft ein Original der anderen Firma', async () => {
  useSessionStore.setState({ user: { id: 'principal-a', tenant_id: 'tenant-a', active_company_id: 'B' } as never, sessionGeneration: 1 });
  coreGet.mockResolvedValue({ id: 'mail-a', company_id: 'A', body_text: 'GEHEIM-A-1111', lab_draft_authorized: true });
  const { Wrapper } = wrapper();
  const { result } = renderHook(() => useOriginalMail('mail-a', true), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.data).toBeUndefined();
  expect(coreGet).toHaveBeenCalledWith('/v3/mail/messages/mail-a?company_id=B', expect.anything());
});
