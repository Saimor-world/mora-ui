/** Geschützte Systembereiche (z. B. Terminal) überleben keinen Reload – sonst bleibt ein Geist ohne Schließen-Knopf. */
describe('paneStore · geschützte Fenster', () => {
  beforeEach(() => { jest.resetModules(); localStorage.clear(); });
  test('gespeichertes Terminal wird beim Laden verworfen, normale Fenster bleiben', async () => {
    localStorage.setItem('saimor_os_panes_v1', JSON.stringify([
      { id: 'a', type: 'terminal', x: 0, y: 0, width: 400, height: 300 },
      { id: 'b', type: 'finder', x: 0, y: 0, width: 400, height: 300 },
    ]));
    const { usePaneStore } = await import('@/lib/store/paneStore');
    expect(usePaneStore.getState().panes.map((p) => p.type)).toEqual(['finder']);
  });
});
