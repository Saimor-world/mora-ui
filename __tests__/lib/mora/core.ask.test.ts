import { mora, readCoreReply } from '@/lib/mora/core';
import { getMoraPresence, setMoraPresence } from '@/lib/universe/moraPresence';
import { corePost } from '@/lib/api/coreClient';

jest.mock('@/lib/api/coreClient', () => ({ corePost: jest.fn() }));
jest.mock('@/lib/api/moraAgentClient', () => ({ buildChatContext: () => ({ route_path: '/os' }), moraAgentClient: { chat: jest.fn() } }));
jest.mock('@/lib/api/cognitionClient', () => ({ executeAgenticLoop: jest.fn() }));

describe('MÔRA-Kern', () => {
  beforeEach(() => { jest.clearAllMocks(); setMoraPresence({ state: 'calm' }); });

  test('CORE-Antwort kommt im vollen Format zurück und MÔRA ist danach fertig', async () => {
    (corePost as jest.Mock).mockResolvedValue({ reply: 'Hallo', sources: [{ id: 's1', label: 'Mail' }], actions: [{ id: 'a', label: 'Öffnen', kind: 'navigate' }] });
    const r = await mora.ask('Hi', { surface: 'universe', context: { pane_id: 'os-universe' } });
    expect(r).toMatchObject({ reply: 'Hallo', brain: 'core' });
    expect(r.sources).toHaveLength(1); expect(r.actions).toHaveLength(1);
    expect((corePost as jest.Mock).mock.calls[0][0]).toBe('/v3/chat');
    expect((corePost as jest.Mock).mock.calls[0][1].context).toMatchObject({ route_path: '/os', pane_id: 'os-universe' });
    expect(getMoraPresence().state).toBe('done');
  });

  test('ohne Antwort: Fehler, MÔRA wird wieder ruhig (kein stiller Ersatz)', async () => {
    (corePost as jest.Mock).mockResolvedValue(null);
    await expect(mora.ask('Hi', { surface: 'universe' })).rejects.toThrow();
    expect(getMoraPresence().state).toBe('calm');
  });

  test('Vorschau-Gehirn nur mit Vorschau-Kontext', async () => {
    const preview = { now: new Date(), tasks: [], events: [], mails: [], docs: [], departments: [] };
    const r = await mora.ask('Hilfe', { surface: 'universe', preview });
    expect(r.brain).toBe('vorschau');
    expect(corePost).not.toHaveBeenCalled();
  });

  test('Hintergrund-Feld bleibt still', async () => {
    (corePost as jest.Mock).mockResolvedValue({});
    await mora.field({ message: 'x' });
    expect(getMoraPresence().state).toBe('calm');
  });

  test('readCoreReply liest auch ältere Formen', () => {
    expect(readCoreReply({ response: 'a' })?.reply).toBe('a');
    expect(readCoreReply({})).toBeNull();
  });
});
