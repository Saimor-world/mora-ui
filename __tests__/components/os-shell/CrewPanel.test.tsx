import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CrewChip } from '@/components/os-shell/CrewPanel';

const crew = { account: 'SAIMÔR', members: [
  { id: 'marius', name: 'Marius', role: 'owner' },
  { id: 'mora', name: 'MÔRA', role: 'host' },
  { id: 'claude', name: 'Claude', role: 'agent' },
  { id: 'astra', name: 'Astra', role: 'agent' },
] };
const msg = (id: string, from: string, at: string, kind = 'note') => ({ id, at, from, to: 'alle', kind, text: `Text ${id}` });

let messages: ReturnType<typeof msg>[] = [];
let postOk = true;
const posts: unknown[] = [];

beforeEach(() => {
  localStorage.clear(); messages = [msg('a', 'astra', '2026-12-21T10:00:00Z')]; postOk = true; posts.length = 0;
  global.fetch = jest.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') { posts.push(JSON.parse(String(init.body))); return { ok: postOk, status: postOk ? 200 : 500, json: async () => ({}) }; }
    return { ok: true, json: async () => ({ crew, messages }) };
  }) as unknown as typeof fetch;
});

async function openPanel() {
  render(<CrewChip />);
  const chip = await screen.findByTestId('crew-chip');
  await act(async () => { fireEvent.click(chip); });
  return screen.findByTestId('crew-input');
}

test('zeigt neue Nachrichten an, bis der Funk geöffnet wurde', async () => {
  render(<CrewChip />);
  const chip = await screen.findByTestId('crew-chip');
  expect(chip).toHaveTextContent('1');
  await act(async () => { fireEvent.click(chip); });
  await waitFor(() => expect(localStorage.getItem('saimor.crew.seen')).toBe('2026-12-21T10:00:00Z'));
});

test('Enter sendet, und erst nach Annahme wird das Feld leer', async () => {
  const input = await openPanel();
  fireEvent.change(input, { target: { value: 'Hallo Crew' } });
  await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
  await waitFor(() => expect(posts).toHaveLength(1));
  expect(posts[0]).toMatchObject({ text: 'Hallo Crew', to: 'alle', kind: 'note' });
  await waitFor(() => expect(input).toHaveValue(''));
});

test('ein fehlgeschlagenes Senden verliert den Text nicht und sagt es', async () => {
  postOk = false;
  const input = await openPanel();
  fireEvent.change(input, { target: { value: 'Wichtig' } });
  await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
  expect(await screen.findByTestId('crew-failed')).toBeInTheDocument();
  expect(input).toHaveValue('Wichtig');
});

test('Shift+Enter sendet nicht', async () => {
  const input = await openPanel();
  fireEvent.change(input, { target: { value: 'Zeile' } });
  await act(async () => { fireEvent.keyDown(input, { key: 'Enter', shiftKey: true }); });
  expect(posts).toHaveLength(0);
});

test('auf jede Nachricht der Crew lässt sich antworten', async () => {
  await openPanel();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Antworten' })); });
  expect(screen.getByText(/Antwort an Astra/)).toBeInTheDocument();
});

test('eine fremde Antwort bringt nichts zum Absturz', async () => {
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ crew: { account: 'x' }, messages: 'kaputt' }) })) as unknown as typeof fetch;
  const { container } = render(<CrewChip />);
  await act(async () => { await Promise.resolve(); });
  expect(container).toBeEmptyDOMElement();
});

test('eine Modellfrage geht per Enter genau einmal an MÔRA', async () => {
  const input = await openPanel();
  fireEvent.change(screen.getByLabelText('An wen'), { target: { value: 'mora' } });
  expect(input.getAttribute('placeholder')).toContain('/modell');
  fireEvent.change(input, { target: { value: '/modell Hallo' } });
  await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
  expect(posts).toHaveLength(1);
  expect(posts[0]).toMatchObject({ text: '/modell Hallo', to: 'mora' });
  expect(input).toHaveValue('');
});
