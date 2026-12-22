// Funk aus dem CORE: Firmenwechsel, kurzer Aussetzer und wiederholtes Senden.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CrewChip } from '@/components/os-shell/CrewPanel';
import { loadCrew, sendCrew, type CrewState } from '@/lib/crew/source';
import { useNavStore } from '@/lib/store/navStore';

jest.mock('@/lib/crew/source', () => ({ crewSource: () => 'core', newClientId: (() => { let n = 0; return () => `ui_${++n}`; })(), loadCrew: jest.fn(), sendCrew: jest.fn() }));
const load = loadCrew as jest.Mock, send = sendCrew as jest.Mock;
const state = (firma: string): CrewState => ({ me: 'chefin', crew: { account: firma, members: [{ id: 'chefin', name: 'Chefin', role: 'owner' }, { id: 'claude', name: 'Claude', role: 'agent' }] },
  messages: [{ id: firma, at: '2026-12-22T10:00:00Z', from: 'claude', to: 'chefin', kind: 'ask', text: `Frage aus ${firma}` }] });

beforeEach(() => { jest.useFakeTimers(); localStorage.clear(); load.mockReset(); send.mockReset(); act(() => { useNavStore.setState({ activeCompanyId: 'a' }); }); });
afterEach(() => { jest.useRealTimers(); });
const flush = () => act(async () => { await Promise.resolve(); });
const openPanel = async () => { render(<CrewChip />); await flush(); fireEvent.click(screen.getByTestId('crew-chip')); await flush(); };

test('nach dem Firmenwechsel zählt eine späte Antwort der alten Firma nicht mehr', async () => {
  let late!: (s: CrewState) => void;
  load.mockImplementation((id: string) => id === 'a' ? new Promise((r) => { late = r; }) : Promise.resolve(state('B')));
  render(<CrewChip />); await flush();
  act(() => { useNavStore.setState({ activeCompanyId: 'b' }); }); await flush();
  await act(async () => { late(state('A')); });
  fireEvent.click(screen.getByTestId('crew-chip')); await flush();
  expect(screen.getByText('Frage aus B')).toBeInTheDocument();
  expect(screen.queryByText('Frage aus A')).toBeNull();
});

test('ein Aussetzer schließt den offenen Funk nicht, der Text bleibt', async () => {
  load.mockResolvedValue(state('A'));
  await openPanel();
  fireEvent.change(screen.getByTestId('crew-input'), { target: { value: 'halb fertig' } });
  load.mockResolvedValue(null);
  await act(async () => { await jest.advanceTimersByTimeAsync(20_000); });
  expect(screen.getByTestId('crew-input')).toHaveValue('halb fertig');
});

test('der zweite Versuch behält die Nummer, eine geänderte Nachricht bekommt eine neue', async () => {
  load.mockResolvedValue(state('A')); send.mockRejectedValue(new Error('weg'));
  await openPanel();
  const field = screen.getByTestId('crew-input');
  const enter = async () => { fireEvent.keyDown(field, { key: 'Enter' }); await flush(); await flush(); };
  fireEvent.change(field, { target: { value: 'Hallo' } });
  await enter(); await enter();
  fireEvent.change(field, { target: { value: 'Hallo!' } });
  await enter();
  const ids = send.mock.calls.map((c) => c[1].clientId);
  expect(ids).toHaveLength(3);
  expect(ids[0]).toBe(ids[1]);
  expect(ids[2]).not.toBe(ids[1]);
  await waitFor(() => expect(screen.getByTestId('crew-failed')).toBeInTheDocument());
});

test('Fragen zählen für die angemeldete Person', async () => {
  load.mockResolvedValue(state('A'));
  render(<CrewChip />); await flush();
  expect(screen.getByTestId('crew-chip')).toHaveAttribute('aria-label', 'Crew-Funk, 1 Frage an dich');
});
