import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MailClient } from '@/features/post/MailClient';
import { useOriginalMail } from '@/features/post/data/usePost';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { readMoraWorkspaceIntent } from '@/lib/os/openMoraWorkspace';
import { captureOpenPostOriginal } from '@/apps/chat/openPostOriginal';
import { usePaneStore } from '@/lib/store/paneStore';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useNavStore } from '@/lib/store/navStore';
import { useDemoStore } from '@/lib/demo/demoStore';
import { currentMailDraftScope, useMailDraftStore } from '@/lib/mail/mailDraft';

jest.mock('@/lib/os-prototype/legacyApps', () => ({ openLegacyApp: jest.fn() }));
jest.mock('@/features/post/data/usePost', () => ({ useOriginalMail: jest.fn() }));

const items = [
  { id: 'mail-first', subject: 'First mail', from: 'first@example.test', snippet: 'First preview', read: false },
  { id: 'mail-second', subject: 'Second mail', from: 'second@example.test', snippet: 'Second preview', read: true },
];
const mockOriginal = useOriginalMail as jest.Mock;
const originalMatchMedia = window.matchMedia;
beforeEach(() => {
  sessionStorage.removeItem('os.post.selection');
  useOsShellStore.setState({ postOpenId: null, postReturn: null });
  window.matchMedia = jest.fn().mockReturnValue({ matches: true });
  mockOriginal.mockReset();
  mockOriginal.mockImplementation((id: string | null) => ({
    data: id ? { ...items.find(m => m.id === id), id, body_text: 'Full body for ' + id } : undefined,
    isError: false, isFetching: false, refetch: jest.fn(),
  }));
});
afterEach(() => {
  cleanup();
  useOsShellStore.setState({ postOpenId: null, postReturn: null });
  window.matchMedia = originalMatchMedia;
});

it('loads the full original for the automatically selected desktop message', () => {
  render(<MailClient items={items} live />);
  expect(mockOriginal).toHaveBeenLastCalledWith('mail-first', true);
  expect(within(screen.getByTestId('post-mail-pane')).getByText('Full body for mail-first')).toBeInTheDocument();
});

it('reveals the exact requested read message even while the unread filter is active', () => {
  render(<MailClient items={items} live />);
  fireEvent.click(screen.getByRole('tab', { name: /Ungelesen/ }));
  act(() => useOsShellStore.getState().setPostOpenId('mail-second'));
  expect(screen.getByRole('tab', { name: /Alle/ })).toHaveAttribute('aria-selected', 'true');
  expect(mockOriginal).toHaveBeenLastCalledWith('mail-second', true);
  expect(within(screen.getByTestId('post-mail-pane')).getByText('Full body for mail-second')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Second mail von/ })).toBeInTheDocument();
});

it('keeps a phone on the inbox without automatically requesting a message', () => {
  window.matchMedia = jest.fn().mockReturnValue({ matches: false });
  render(<MailClient items={items} live />);
  expect(mockOriginal).toHaveBeenLastCalledWith(null, true);
  expect(screen.getByText('Nichts geöffnet.')).toBeInTheDocument();
});

it('shows only linked work for the selected original and hides it outside live mail', () => {
  const relatedTasks = [
    { id: 'task-first', title: 'First task', status: 'backlog' as const, source: { kind: 'mail' as const, mail_id: 'mail-first' } },
    { id: 'task-second', title: 'Second task', status: 'in_progress' as const, source: { kind: 'mail' as const, mail_id: 'mail-second' } },
  ];
  const { rerender } = render(<MailClient items={items} live relatedTasks={relatedTasks} />);
  expect(screen.getByTestId('post-linked-work')).toHaveTextContent('First task');
  expect(screen.queryByText('Second task')).not.toBeInTheDocument();
  act(() => useOsShellStore.getState().setPostOpenId('mail-second'));
  expect(screen.getByTestId('post-linked-work')).toHaveTextContent('Second task');
  expect(screen.queryByText('First task')).not.toBeInTheDocument();
  rerender(<MailClient items={items} live={false} relatedTasks={relatedTasks} />);
  expect(screen.queryByTestId('post-linked-work')).not.toBeInTheDocument();
});

it('passes the exact task and mail identity to navigation and stays on the message if it fails', () => {
  const task = { id: 'task-first', title: 'Angebot prüfen', status: 'backlog' as const, source: { kind: 'mail' as const, mail_id: 'mail-first' } };
  const openTask = jest.fn().mockReturnValue(false);
  render(<MailClient items={items} live relatedTasks={[task]} onOpenRelatedTask={openTask} />);
  fireEvent.click(screen.getByRole('button', { name: 'Angebot prüfen' }));
  expect(openTask).toHaveBeenCalledWith(task, 'mail-first');
  expect(screen.getByText('Der Arbeitsort ist derzeit nicht eindeutig verfügbar. Die Nachricht bleibt geöffnet.')).toBeInTheDocument();
  expect(within(screen.getByTestId('post-mail-pane')).getByText('Full body for mail-first')).toBeInTheDocument();
});

describe('Antwort mit MÔRA uses the native reply workflow', () => {
  const twins = [
    { id: 'mail-a', subject: 'Termin', from: 'Mira <mira@example.invalid>', snippet: 'Vorschau A', read: false },
    { id: 'mail-b', subject: 'Termin', from: 'Mira <mira@example.invalid>', snippet: 'Vorschau B', read: false },
  ];
  const originals = [
    { ...twins[0], message_id: 'provider-a', body_text: 'Bitte Dienstag um 10 Uhr bestätigen.' },
    { ...twins[1], message_id: 'provider-b', body_text: 'Bitte Donnerstag um 14 Uhr verschieben.' },
  ];
  beforeEach(() => {
    useSessionStore.setState({ user: { id: 'reader', tenant_id: 'tenant-test', name: 'Test', role: 'owner', active_company_id: 'company-a' } as never, sessionGeneration: 1 });
    useNavStore.setState({ activeCompanyId: 'company-a' });
    useDemoStore.getState().setDemoCompany(null);
    usePaneStore.setState({ panes: [], activePaneId: null, nextZIndex: 500 });
    useMailDraftStore.setState({ drafts: {} });
    useOsShellStore.setState({ moraDraft: null, moraOpen: false });
    mockOriginal.mockImplementation((id: string | null) => ({
      data: originals.find(m => m.id === id), isError: false, isFetching: false, refetch: jest.fn(),
    }));
  });
  afterEach(() => {
    cleanup();
    usePaneStore.setState({ panes: [], activePaneId: null, nextZIndex: 500 });
    useMailDraftStore.setState({ drafts: {} });
    useSessionStore.getState().resetStore();
    useNavStore.setState({ activeCompanyId: null });
    useDemoStore.getState().setDemoCompany(null);
  });

  it('passes the selected full body and exact reply identity even for identical subjects and senders', () => {
    const scope = currentMailDraftScope();
    useMailDraftStore.getState().startReply(scope, { messageId: 'other', to: 'other@example.invalid', subject: 'Existing' }, 'Nicht gesendet');
    const before = useMailDraftStore.getState().drafts;
    render(<MailClient items={twins} live />);
    const reply = () => screen.getByRole('button', { name: 'Antwort mit MÔRA' });
    fireEvent.click(reply());
    const first = readMoraWorkspaceIntent();
    expect(first?.mailReply).toEqual({ messageId: 'provider-a', to: 'mira@example.invalid', subject: 'Re: Termin' });
    expect(first?.references).toEqual([{ type: 'mail', id: 'mail-a', scope: 'user' }]);
    expect(first?.draftQuestion).toContain(originals[0].body_text);
    expect(first?.draftQuestion).not.toContain(originals[1].body_text);
    fireEvent.click(screen.getAllByTestId('post-mail-row')[1]);
    fireEvent.click(reply());
    const second = readMoraWorkspaceIntent();
    expect(second?.requestId).not.toBe(first?.requestId);
    expect(second?.mailReply).toEqual({ messageId: 'provider-b', to: 'mira@example.invalid', subject: 'Re: Termin' });
    expect(second?.references).toEqual([{ type: 'mail', id: 'mail-b', scope: 'user' }]);
    expect(second?.draftQuestion).toContain(originals[1].body_text);
    expect(second?.draftQuestion).not.toContain(originals[0].body_text);
    expect(second?.draftQuestion).toContain('sende nichts');
    const pane = usePaneStore.getState().getPane('chat-main');
    expect(pane?.data.initialMessage).toBe(second?.draftQuestion);
    expect(JSON.stringify(pane)).not.toContain(originals[1].body_text);
    expect(usePaneStore.getState().panes.filter(p => p.id === 'chat-main')).toHaveLength(1);
    expect(useMailDraftStore.getState().drafts).toBe(before);
    expect(useMailDraftStore.getState().drafts[scope]?.sending).toBe(false);
    expect(useOsShellStore.getState().moraDraft).toBeNull();
  });

  it('returns from a captured MÔRA source to the selected original in the Post reading pane', () => {
    render(<MailClient items={twins} live />);
    fireEvent.click(screen.getAllByTestId('post-mail-row')[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Antwort mit MÔRA' }));
    const launch = readMoraWorkspaceIntent();
    if (!launch) throw new Error('Missing MÔRA launch');
    const goBack = captureOpenPostOriginal(launch, 'chat-main');
    expect(goBack).not.toBeNull();
    fireEvent.click(screen.getAllByTestId('post-mail-row')[0]);
    expect(within(screen.getByTestId('post-mail-pane')).getByText(originals[0].body_text)).toBeInTheDocument();
    act(() => { goBack?.(); });
    const pane = within(screen.getByTestId('post-mail-pane'));
    expect(pane.getByText(originals[1].body_text)).toBeInTheDocument();
    expect(pane.queryByText(originals[0].body_text)).not.toBeInTheDocument();
    expect(useMailDraftStore.getState().drafts).toEqual({});
  });

  it.each(['loading', 'error', 'wrong-id', 'preview-only', 'not-live'] as const)('does not prepare a reply from %s data', (state) => {
    mockOriginal.mockReturnValue({
      data: state === 'wrong-id' ? originals[1] : state === 'preview-only' ? twins[0] : originals[0],
      isError: state === 'error', isFetching: state === 'loading', refetch: jest.fn(),
    });
    render(<MailClient items={twins} live={state !== 'not-live'} />);
    const button = screen.getByRole('button', { name: 'Antwort mit MÔRA' });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(readMoraWorkspaceIntent()).toBeNull();
  });

  it('does not launch into a different company context', () => {
    useNavStore.setState({ activeCompanyId: 'company-b' });
    render(<MailClient items={twins} live />);
    expect(screen.getByRole('status')).toHaveTextContent('Firma wird gewechselt');
    expect(screen.queryByTestId('post-mail-row')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Antwort mit MÔRA' })).toBeNull();
    expect(readMoraWorkspaceIntent()).toBeNull();
  });
});

it('restores B after reopening Post and discards it on a company switch', () => {
  useSessionStore.setState({ user: { id: 'm', tenant_id: 't', active_company_id: 'A' } as never });
  useNavStore.setState({ activeCompanyId: 'A' });
  const first = render(<MailClient items={items} live />);
  fireEvent.click(screen.getByRole('button', { name: /Second mail von/ }));
  first.unmount();
  render(<MailClient items={items} live />);
  expect(screen.getByText('Full body for mail-second')).toBeVisible();
  act(() => {
    useSessionStore.setState({ user: { id: 'm', tenant_id: 't', active_company_id: 'B' } as never });
    useNavStore.setState({ activeCompanyId: 'B' });
  });
  expect(screen.queryByText('Full body for mail-second')).toBeNull();
  expect(sessionStorage.getItem('os.post.selection')).not.toContain('mail-second');
});
