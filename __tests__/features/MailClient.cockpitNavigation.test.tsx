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
