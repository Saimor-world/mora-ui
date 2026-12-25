import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as today from '@/lib/os/useScopedToday';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MailClient } from '@/features/post/MailClient';
import { useOriginalMail } from '@/features/post/data/usePost';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useNavStore } from '@/lib/store/navStore';
import { useDemoStore } from '@/lib/demo/demoStore';
import { coreGet, corePost } from '@/lib/api/http';

jest.mock('@/lib/os-prototype/legacyApps', () => ({ openLegacyApp: jest.fn() }));
jest.mock('@/features/post/data/usePost', () => ({ useOriginalMail: jest.fn() }));
jest.mock('@/lib/api/http', () => ({
  ...jest.requireActual('@/lib/api/http'),
  coreGet: jest.fn(),
  corePost: jest.fn(),
  isLocalDemoFallback: () => false,
}));

const twins = [
  { id: 'mail-a', subject: 'Reservierung Samstag', from: 'Anna <anna@example.test>', snippet: 'A', read: false },
  { id: 'mail-b', subject: 'Reservierung Samstag', from: 'Anna <anna@example.test>', snippet: 'B', read: false },
];
const originals = {
  'mail-a': { ...twins[0], company_id: 'company-a', from_addr: 'anna@example.test', body_text: 'GEHEIM-A-1111', lab_draft_authorized: true },
  'mail-b': { ...twins[1], company_id: 'company-a', from_addr: 'anna@example.test', body_text: 'GEHEIM-B-2222', lab_draft_authorized: true },
};

const mockOriginal = useOriginalMail as jest.Mock;
const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  sessionStorage.removeItem('os.post.selection');
  useOsShellStore.setState({ postOpenId: null, postReturn: null });
  useSessionStore.setState({ user: { id: 'marius', tenant_id: 'tenant-hq', name: 'Marius', role: 'owner', active_company_id: 'company-a' } as never, sessionGeneration: 1 });
  useNavStore.setState({ activeCompanyId: 'company-a' });
  useDemoStore.getState().setDemoCompany(null);
  window.matchMedia = jest.fn().mockReturnValue({ matches: true });
  mockOriginal.mockReset();
  mockOriginal.mockImplementation((id: string | null) => ({
    data: id ? originals[id as keyof typeof originals] : undefined,
    isError: false, isFetching: false, refetch: jest.fn(),
  }));
  jest.mocked(coreGet).mockReset();
  jest.mocked(corePost).mockReset();
  jest.mocked(coreGet).mockImplementation(async (path: string) => {
    if (String(path).includes('/lab-draft')) {
      const mailId = String(path).includes('mail-b') ? 'mail-b' : 'mail-a';
      return { mail_id: mailId, company_id: 'company-a', status: mailId === 'mail-b' ? 'rejected' : 'idle', reason: mailId === 'mail-b' ? 'Nicht belegt' : undefined };
    }
    return null;
  });
});

afterEach(() => {
  cleanup();
  window.matchMedia = originalMatchMedia;
  useSessionStore.getState().resetStore();
  useNavStore.setState({ activeCompanyId: null });
  useDemoStore.getState().setDemoCompany(null);
});

it('verwirft Titel und Fehler von Mail B, sobald Mail A geöffnet wird', async () => {
  jest.mocked(corePost).mockRejectedValue(new Error('abgelehnt'));
  render(<MailClient items={twins} live relatedTasks={[{ id: 'task-b', title: 'Reservierung B prüfen', status: 'backlog', source: { kind: 'mail', mail_id: 'mail-b' }, assignee: 'Marius' }]} />);
  const rows = screen.getAllByTestId('post-mail-row');
  fireEvent.click(rows[1]);
  const title = await screen.findByTestId('post-linked-task-title');
  expect(title).toHaveValue('Reservierung B prüfen');
  fireEvent.change(title, { target: { value: 'Titel nur von Mail B' } });
  await act(async () => { fireEvent.click(screen.getByTestId('post-linked-task-save')); });
  expect(await screen.findByTestId('post-linked-task-error')).toHaveTextContent('Der Titel konnte nicht gespeichert werden.');
  expect(screen.getByTestId('post-linked-task-title')).toHaveValue('Titel nur von Mail B');
  expect(await screen.findByText('MÔRA hat den Entwurf verworfen.')).toBeVisible();

  fireEvent.click(rows[0]);
  await waitFor(() => expect(screen.getByTestId('post-mail-pane')).toHaveTextContent('GEHEIM-A-1111'));
  expect(screen.getByTestId('post-linked-task-title')).toHaveValue('Reservierung Samstag');
  expect(screen.queryByDisplayValue('Titel nur von Mail B')).toBeNull();
  expect(screen.queryByTestId('post-linked-task-error')).toBeNull();
  expect(screen.queryByText('MÔRA hat den Entwurf verworfen.')).toBeNull();
  expect(screen.queryByText('GEHEIM-B-2222')).toBeNull();
  expect(screen.getByTestId('post-linked-task-form').compareDocumentPosition(screen.getByTestId('post-lab-review')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('legt den Eintrag mit source.mail_id an und behält assignee nach dem Speichern', async () => {
  jest.mocked(corePost).mockResolvedValue({
    id: 'task_mail_b', title: 'Reservierung B prüfen', status: 'backlog', company_id: 'company-a',
    assignee: 'Marius', source: { kind: 'mail', mail_id: 'mail-b' },
  });
  render(<MailClient items={twins} live />);
  fireEvent.click(screen.getAllByTestId('post-mail-row')[1]);
  const title = await screen.findByTestId('post-linked-task-title');
  fireEvent.change(title, { target: { value: 'Reservierung B prüfen' } });
  await act(async () => { fireEvent.click(screen.getByTestId('post-linked-task-save')); });
  expect(corePost).toHaveBeenCalledWith('/v3/tasks', {
    title: 'Reservierung B prüfen',
    company_id: 'company-a',
    source: { kind: 'mail', mail_id: 'mail-b' },
  }, expect.anything());
  expect(await screen.findByText('Zuständig: Marius')).toBeVisible();
});

it.each([[null, true], ['company-b', false]])('benennt eine automatisch entstandene Aufgabe um (Firma laut CORE: %s)', async (company_id, saved) => {
  jest.mocked(corePost).mockResolvedValue({ id: 'task-auto', title: 'Angebot Weber', status: 'backlog', company_id, source: { kind: 'mail', mail_id: 'mail-a' } });
  render(<MailClient items={twins} live relatedTasks={[{ id: 'task-auto', title: 'Bitte ein Angebot', status: 'backlog', source: { kind: 'mail', mail_id: 'mail-a' } }]} />);
  fireEvent.click(screen.getAllByTestId('post-mail-row')[0]);
  fireEvent.change(await screen.findByTestId('post-linked-task-title'), { target: { value: 'Angebot Weber' } });
  await act(async () => { fireEvent.click(screen.getByTestId('post-linked-task-save')); });
  expect(corePost).toHaveBeenCalledWith('/v3/tasks/task-auto', { title: 'Angebot Weber' }, expect.anything());
  expect(Boolean(screen.queryByTestId('post-linked-task-error'))).toBe(!saved);
});

it('refreshes Today links only after workspace targets are ready', async () => {
  const client = new QueryClient();
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const refresh = jest.spyOn(client, 'invalidateQueries').mockReturnValue(pending);
  const notify = jest.fn();
  window.addEventListener(today.TODAY_INVALIDATE_EVENT, notify);
  try {
    jest.mocked(corePost).mockResolvedValue({
      id: 'task-b', title: 'Rückruf', company_id: 'company-a',
      source: { kind: 'mail', mail_id: 'mail-b' },
    });
    render(<QueryClientProvider client={client}><MailClient items={twins} live /></QueryClientProvider>);
    fireEvent.click(screen.getAllByTestId('post-mail-row')[1]);
    fireEvent.change(await screen.findByTestId('post-linked-task-title'), { target: { value: 'Rückruf' } });
    fireEvent.click(screen.getByTestId('post-linked-task-save'));
    await waitFor(() => expect(refresh).toHaveBeenCalledWith({ queryKey: ['lea-world'] }));
    expect(notify).not.toHaveBeenCalled();
    await act(async () => { release(); await pending; });
    expect(notify).toHaveBeenCalledTimes(1);
  } finally {
    release();
    window.removeEventListener(today.TODAY_INVALIDATE_EVENT, notify);
    client.clear();
  }
});

it('preserves input during revalidation and locks saving until the original is confirmed', async () => {
  let fetching = false;
  mockOriginal.mockImplementation((id: keyof typeof originals) => ({
    data: originals[id], isError: false, isFetching: fetching,
  }));
  const view = render(<MailClient items={twins} live />);
  fireEvent.click(screen.getAllByTestId('post-mail-row')[1]);
  fireEvent.change(await screen.findByTestId('post-linked-task-title'), {target:{value:'Nur B'}});
  fetching = true;
  view.rerender(<MailClient items={twins} live />);
  expect(screen.getByTestId('post-linked-task-save')).toBeDisabled();
  fetching = false;
  view.rerender(<MailClient items={twins} live />);
  expect(screen.getByTestId('post-linked-task-title')).toHaveValue('Nur B');
  expect(screen.getByTestId('post-linked-task-save')).toBeEnabled();
  expect(corePost).not.toHaveBeenCalled();
  await screen.findByText('MÔRA hat den Entwurf verworfen.');
});

it.each([{company_id: 'company-b'}, {company_id: undefined}, {folder_id: 'other'}, {title: 'A'}, {source: null}])(
  'rejects an unconfirmed task %j', async mismatch => {
    jest.mocked(corePost).mockResolvedValue({
      id: 'task-b', title: 'Reservierung Samstag', company_id: 'company-a', folder_id: 'office',
      source: { kind: 'mail', mail_id: 'mail-b' }, ...mismatch,
    });
    render(<MailClient items={twins} live taskFolders={[{id:'office', department:'service', label:'Büro'}]} />);
    fireEvent.click(screen.getAllByTestId('post-mail-row')[1]);
    fireEvent.click(await screen.findByTestId('post-linked-task-save'));
    expect(await screen.findByTestId('post-linked-task-error')).toBeVisible();
    expect(corePost).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Verknüpfter Eintrag')).toBeNull();
  }
);

it('zeigt die Aufgabe an jeder Mail des Gesprächs und übernimmt einen daneben geänderten Titel', async () => {
  const task = (title: string) => [{ id: 'task-talk', title, status: 'backlog' as const, source: { kind: 'mail' as const, mail_id: 'mail-a', mail_ids: ['mail-a', 'mail-b'] } }];
  const { rerender } = render(<MailClient items={twins} live relatedTasks={task('Tisch prüfen')} />);
  for (const row of screen.getAllByTestId('post-mail-row')) {
    fireEvent.click(row);
    expect(await screen.findByTestId('post-linked-task-title')).toHaveValue('Tisch prüfen');
  }
  rerender(<MailClient items={twins} live relatedTasks={task('Tisch bestätigt')} />);
  expect(screen.getByTestId('post-linked-task-title')).toHaveValue('Tisch bestätigt');
  fireEvent.change(screen.getByTestId('post-linked-task-title'), { target: { value: 'Mein Entwurf' } });
  rerender(<MailClient items={twins} live relatedTasks={task('Tisch frei')} />);
  expect(screen.getByTestId('post-linked-task-title')).toHaveValue('Mein Entwurf');
});
