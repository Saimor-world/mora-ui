import { fireEvent, render, screen, within } from '@testing-library/react';
import { BridgeWindowList } from '@/components/os-shell/BridgeWindowList';
import { usePaneStore } from '@/lib/store/paneStore';

const pane = { id: 'os-calendar', type: 'calendar' as const, title: 'Kalender', size: { width: 840, height: 620 } };
beforeEach(() => usePaneStore.getState().reset());
afterEach(() => usePaneStore.getState().reset());

test('restores a minimized OS window without creating another one', () => {
  const store = usePaneStore.getState();
  store.openPane(pane);
  store.minimizePane(pane.id);
  render(<BridgeWindowList />);
  fireEvent.click(screen.getByRole('button', { name: 'Fenster: 0 sichtbar, 1 minimiert' }));
  fireEvent.click(within(screen.getByRole('list', { name: 'Arbeitsfenster' })).getByRole('button', { name: /Kalender.*Minimiert/ }));
  expect(usePaneStore.getState().panes).toHaveLength(1);
  expect(store.getPane(pane.id)?.minimized).toBe(false);
  expect(screen.getByRole('button', { name: 'Fenster: 1 sichtbar, 0 minimiert' })).toHaveFocus();
  expect(screen.queryByRole('list', { name: 'Arbeitsfenster' })).not.toBeInTheDocument();
});

test('excludes classic-only panes and returns focus on Escape', () => {
  const store = usePaneStore.getState();
  store.openPane({ ...pane, id: 'classic-calendar' });
  store.openPane(pane);
  render(<BridgeWindowList />);
  const trigger = screen.getByRole('button', { name: 'Fenster: 1 sichtbar, 0 minimiert' });
  fireEvent.click(trigger);
  const items = within(screen.getByRole('list', { name: 'Arbeitsfenster' })).getAllByRole('button');
  expect(items).toHaveLength(1);
  fireEvent.keyDown(items[0], { key: 'Escape' });
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
});
