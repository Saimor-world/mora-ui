import { openOriginalMail, returnFromOriginalMail } from '@/features/post/originalMail';
import { openDeskPost } from '@/lib/os/deskWindows';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { usePaneStore } from '@/lib/store/paneStore';

beforeEach(() => {
  usePaneStore.setState({ panes: [], activePaneId: null });
  useOsShellStore.setState({ activeFeatureId: 'universe', postReturn: null, postOpenId: null });
  document.body.innerHTML = '<div class="os-shell" data-place="universe"></div>';
});

test('Originalmail und Kalender bleiben unabhängig verschiebbar, Rückweg behält den Desktop', () => {
  const store = usePaneStore.getState();
  openOriginalMail('original-42');
  const shell = useOsShellStore.getState();
  expect(shell.activeFeatureId).toBe('universe');
  expect(shell.postOpenId).toBe('original-42');
  expect(store.getPane('os-post')?.data).toBeUndefined();
  store.updatePanePosition('os-post', 85, 82);
  openLegacyApp('calendar', { date:'2026-12-14' });
  expect(store.getPane('os-calendar')?.size.width).toBeLessThan(window.innerWidth);
  expect(store.getPane('os-calendar')?.data.date).toBe('2026-12-14');
  store.removePane('os-calendar');
  returnFromOriginalMail(shell.postReturn!);
  expect(store.getPane('os-post')?.minimized).toBe(true);
  expect(openDeskPost()).toBe(true);
  expect(store.getPane('os-post')).toMatchObject({ minimized:false,position:{x:85,y:82} });
  expect(usePaneStore.getState().panes).toHaveLength(1);
});

test('ohne Desktop bleibt die eigenständige Post erreichbar', () => {
  document.body.innerHTML = '';
  openOriginalMail('original-17');
  expect(useOsShellStore.getState().activeFeatureId).toBe('post');
  expect(usePaneStore.getState().panes).toHaveLength(0);
});
