import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { coreGet, corePost } from '@/lib/api/http';
import { LabReview } from '@/features/post/LabReview';

jest.mock('@/lib/api/http', () => ({ coreGet: jest.fn(), corePost: jest.fn() }));
jest.mock('@/lib/demo/demoSourceGuard', () => ({ capturePersonalSourceScope: () => () => true }));
jest.mock('@/lib/store/navStore', () => ({ useNavStore: { getState: () => ({ activeCompanyId: 'B' }) } }));

const view = <LabReview mailId="two" company="B" identity="user" />;
const scope = { company_id: 'B', mail_id: 'two' };
const draft = { ...scope, status: 'draft', body: 'Vorschlag', reason: 'Terminkonflikt' };

it('starts only on request, restores by GET and shows one reasoned draft', async () => {
  jest.mocked(coreGet).mockResolvedValueOnce({ ...scope, status: 'idle' }).mockResolvedValueOnce(draft);
  jest.mocked(corePost).mockResolvedValueOnce({ ...scope, status: 'running' });
  const first = render(view);
  const start = await screen.findByRole('button', { name: /anfordern/ });
  expect(corePost).not.toHaveBeenCalled();
  fireEvent.click(start);
  await screen.findByText(/bereitet/);
  first.unmount();
  render(view);
  await screen.findByText('Terminkonflikt');
  expect(screen.getAllByText('Vorschlag')).toHaveLength(1);
  expect(screen.queryByRole('button')).toBeNull();
  expect(corePost).toHaveBeenCalledTimes(1);
  expect(corePost).toHaveBeenCalledWith('/v3/mail/messages/two/lab-draft', { company_id: 'B' }, expect.anything());
});

it.each([{company_id:'A'}, {mail_id:'one'}, {reason:' '}])('fails closed for %j', async change => {
  jest.mocked(coreGet).mockResolvedValueOnce({ ...draft, ...change });
  render(view);
  await screen.findByText('Status nicht verfügbar.');
  expect(screen.queryByText('Vorschlag')).toBeNull();
});
