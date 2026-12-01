import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MailClient } from '@/features/post/MailClient';
import { useOriginalMail } from '@/features/post/data/usePost';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';

jest.mock('@/lib/os-prototype/legacyApps', () => ({ openLegacyApp: jest.fn() }));
jest.mock('@/features/post/data/usePost', () => ({ useOriginalMail: jest.fn() }));

const items = [
  { id: 'mail-first', subject: 'First mail', from: 'first@example.test', snippet: 'First preview', read: false },
  { id: 'mail-second', subject: 'Second mail', from: 'second@example.test', snippet: 'Second preview', read: true },
];
const mockOriginal = useOriginalMail as jest.Mock;
const originalMatchMedia = window.matchMedia;
beforeEach(() => {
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
