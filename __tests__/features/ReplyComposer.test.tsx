import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReplyComposer } from '@/features/post/ReplyComposer';
import { CoreError, corePost } from '@/lib/api/http';
import { useReplyDrafts } from '@/lib/mail/replyDraft';
import { mora } from '@/lib/mora/core';
import { useNavStore } from '@/lib/store/navStore';
import { useSessionStore } from '@/lib/store/sessionStore';

jest.mock('@/lib/api/http', () => ({ ...jest.requireActual('@/lib/api/http'), corePost: jest.fn() }));
jest.mock('@/lib/demo/demoSourceGuard', () => ({ ...jest.requireActual('@/lib/demo/demoSourceGuard'), capturePersonalSourceScope: () => () => true }));

const post = jest.mocked(corePost), ask = jest.spyOn(mora, 'ask');
const mail = { id: 'm1', from: 'Clara Weber <clara@example.test>', from_addr: 'Clara Weber <clara@example.test>', reply_to: 'clara@example.test', subject: 'Catering', body_text: 'Geht das für 40 Personen?' };
const onOpenMail = jest.fn();
const view = (over = {}) => render(<ReplyComposer mail={{ ...mail, ...over }} company="c1" identity="i" onOpenMail={onOpenMail} />);
const open = (over = {}) => { view(over); fireEvent.click(screen.getByTestId('post-reply-open')); };
const field = () => screen.getByLabelText('Deine Antwort') as HTMLTextAreaElement;
const write = (value: string) => fireEvent.change(field(), { target: { value } });
const send = () => act(async () => { fireEvent.click(screen.getByTestId('post-reply-send')); });
const conflict = (code: string, last_id?: string) => new CoreError(code, 409, { code, message: `Hinweis ${code}`, last_id });

beforeEach(() => {
  post.mockReset(); ask.mockReset(); onOpenMail.mockReset();
  useReplyDrafts.setState({ drafts: {} });
  useNavStore.setState({ activeCompanyId: 'c1' });
  post.mockResolvedValue({ mail_id: 'm1', sent_id: 's1', to: 'clara@example.test', sent_at: new Date().toISOString() });
});
afterEach(cleanup);

it('sendet genau den sichtbaren Text an die sichtbare Adresse, erst auf Klick', async () => {
  open();
  expect(screen.getByTestId('post-reply-to')).toHaveTextContent('clara@example.test');
  expect(screen.getByTestId('post-reply-send')).toBeDisabled();
  write('Gern, 40 Personen passt.');
  expect(post).not.toHaveBeenCalled();
  await send();
  expect(post.mock.calls).toEqual([['/v3/mail/messages/m1/reply', { company_id: 'c1', to: 'clara@example.test', body: 'Gern, 40 Personen passt.' }, { throwAuthErrors: true }]]);
  expect(screen.getByTestId('post-reply-sent')).toHaveTextContent('Gesendet an clara@example.test.');
  fireEvent.click(screen.getByTestId('post-reply-open'));
  expect(field()).toHaveValue('');
  write('Nachtrag');
  await send();
  expect(post.mock.calls[1][1]).toMatchObject({ body: 'Nachtrag', last_id: 's1' });
});

it('MÔRA füllt nur das Feld, sendet nichts und überschreibt keinen eigenen Text', async () => {
  let answer!: (r: never) => void;
  ask.mockReturnValue(new Promise((r) => { answer = r as never; }));
  open();
  fireEvent.click(screen.getByTestId('post-reply-suggest'));
  expect(field()).toBeDisabled();
  expect(ask.mock.calls[0][0]).toContain('Geht das für 40 Personen?');
  await act(async () => { answer({ reply: ' Gern, der Preis ist [Preis]. ', sources: [], actions: [{ id: 'x', label: 'Senden', risk: 'confirm_external' }], brain: 'core' } as never); });
  expect(field()).toHaveValue('Gern, der Preis ist [Preis].');
  expect(screen.queryByTestId('post-reply-suggest')).toBeNull();
  expect(post).not.toHaveBeenCalled();

  await send();
  expect(post).not.toHaveBeenCalled();
  expect(screen.getByTestId('post-reply-missing')).toHaveTextContent('[Preis]');
  write('Gern, der Preis ist 480 Euro.');
  await send();
  expect(post).toHaveBeenCalledTimes(1);
});

it('fragt nach, wenn inzwischen eine neuere Mail kam, und gibt nur für diesen Stand frei', async () => {
  post.mockRejectedValueOnce(conflict('newer_mail', 'm2'));
  open(); write('Gern.'); await send();
  expect(screen.getByRole('alert')).toHaveTextContent('Hinweis newer_mail');
  expect(field()).toHaveValue('Gern.');
  fireEvent.click(screen.getByText('Neuere Mail lesen'));
  expect(onOpenMail).toHaveBeenCalledWith('m2');
  expect(screen.getByTestId('post-reply-send')).toHaveTextContent('Trotzdem senden');
  await send();
  expect(post.mock.calls[1][1]).toMatchObject({ body: 'Gern.', last_id: 'm2' });
});

it.each([
  ['keine Verbindung', () => post.mockResolvedValueOnce(null), 'send_unclear', 'unklar'],
  ['Serverfehler', () => post.mockRejectedValueOnce(new CoreError('x', 500)), 'send_unclear', 'unklar'],
  ['abgelehnt', () => post.mockRejectedValueOnce(new CoreError('x', 422)), 'not_sent', 'nichts gesendet'],
  ['neu verbinden', () => post.mockRejectedValueOnce(conflict('mail_reauth_required')), 'mail_reauth_required', 'Hinweis'],
])('sagt bei „%s“ ehrlich, ob etwas rausging, und behält den Text', async (_name, fail, code, text) => {
  fail(); open(); write('Mein Text'); await send();
  expect(screen.getByTestId('post-reply-problem')).toHaveAttribute('data-code', code);
  expect(screen.getByTestId('post-reply-problem')).toHaveTextContent(text);
  expect(field()).toHaveValue('Mein Text');
  expect(screen.queryByTestId('post-reply-sent')).toBeNull();
});

it('behält den Entwurf beim Wechsel zwischen Mails, trennt sie und vergisst ihn beim Abmelden', async () => {
  open(); write('Für Clara');
  cleanup(); view({ id: 'm2' });
  expect(screen.queryByLabelText('Deine Antwort')).toBeNull();
  cleanup(); view();
  expect(field()).toHaveValue('Für Clara');
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('Für Clara');
  act(() => { useSessionStore.setState((s) => ({ sessionGeneration: s.sessionGeneration + 1 })); });
  await waitFor(() => expect(screen.queryByLabelText('Deine Antwort')).toBeNull());
});

it('sagt, wenn Antworten laut Absender woanders hingehen', () => {
  open({ reply_to: 'buero@example.test' });
  expect(screen.getByTestId('post-reply')).toHaveTextContent('Der Absender möchte Antworten an diese Adresse');
});
