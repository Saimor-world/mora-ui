import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
jest.mock('@/lib/os-prototype/legacyApps', () => ({ ...jest.requireActual('@/lib/os-prototype/legacyApps'), openLegacyApp: jest.fn() }));

jest.mock('@/lib/os-prototype/useCoreHealth', () => ({
  useCoreHealth: () => ({ data: { state: 'offline', build: null, environment: null }, isLoading: false }),
}));
jest.mock('@/lib/api/moraAgentClient', () => ({ moraAgentClient: { chat: jest.fn() } }));
jest.mock('@/lib/api/searchClient', () => ({ searchGlobal: jest.fn() }));

jest.mock('@/features/home/index', () => ({ __esModule: true, default: () => require('react').createElement('div', { 'data-testid': 'feature-home' }, 'home') }));
jest.mock('@/features/today/index', () => ({ __esModule: true, default: () => require('react').createElement('div', { 'data-testid': 'feature-today' }, 'today') }));
jest.mock('@/features/mora/index', () => ({ __esModule: true, default: () => require('react').createElement('div', { 'data-testid': 'feature-mora' }, 'mora') }));
jest.mock('@/features/finance/index', () => ({ __esModule: true, default: () => require('react').createElement('div', { 'data-testid': 'feature-finance' }, 'finance') }));
jest.mock('@/features/post/index', () => ({ __esModule: true, default: () => require('react').createElement('div', { 'data-testid': 'feature-post' }, 'post') }));
jest.mock('@/features/knowledge/index', () => ({ __esModule: true, default: () => require('react').createElement('div', { 'data-testid': 'feature-knowledge' }, 'knowledge') }));
jest.mock('@/features/settings/index', () => ({ __esModule: true, default: () => require('react').createElement('div', { 'data-testid': 'feature-settings' }, 'settings') }));
jest.mock('@/features/labs/index', () => ({ __esModule: true, default: () => require('react').createElement('div', { 'data-testid': 'feature-labs' }, 'labs') }));

import { OsShell } from '@/components/os-shell/OsShell';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';

function renderShell(preview = false) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><OsShell preview={preview} /></QueryClientProvider>);
}

describe('OsShell navigation', () => {
  beforeEach(() => {
    localStorage.setItem('mora.onboarding.done', '1');
    window.history.replaceState(null, '', '/os');
    (openLegacyApp as jest.Mock).mockClear();
    useOsShellStore.setState({ activeFeatureId: 'home', moraOpen: false, paletteOpen: false });
    // SAIMÔR's own organization: sees Finance, Labs and the classic surface. Customers: own test below.
    useSessionStore.setState({ user: { id: 'u1', name: 'Test Owner', role: 'owner', tenant_id: 'tenant-saimor-hq' } as any });
  });

  it('renders the six primary surfaces and Labs from manifests', async () => {
    renderShell();
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    for (const label of ['Universe', 'Post', 'Heute', 'Mehr']) {
      expect(within(nav).getByRole('button', { name: label })).toBeInTheDocument();
    }
    for (const label of ['Finance', 'Labs & System', 'Home']) {
      expect(within(nav).queryByRole('button', { name: label })).toBeNull();
    }
    // Block 1 (Gok): keine Seitenleiste mehr; Wissen und Einstellungen liegen unter „Mehr“.
    for (const label of ['Wissen', 'Einstellungen']) expect(within(nav).queryByRole('button', { name: label })).toBeNull();
    expect(within(nav).getByRole('button', { name: 'MÔRA' })).toBeInTheDocument();
    expect(await screen.findByTestId('feature-home')).toBeInTheDocument();
    expect(screen.getByTestId('legacy-shell-link')).toHaveAttribute('href', '/home?classic=1');
  });

  it('consumes a document handoff once through the existing pane after session boot', async () => {
    window.history.replaceState(null, '', '/os?open_node=node-1#knowledge');
    renderShell();
    await waitFor(() => expect(openLegacyApp).toHaveBeenCalledWith('document', { nodeId: 'node-1' }));
    expect(openLegacyApp).toHaveBeenCalledTimes(1);
    expect(window.location.search).not.toContain('open_node');
  });

  it('navigates via manifests and reflects it in the hash', async () => {
    renderShell();
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Mehr' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finance' }));
    expect(await screen.findByTestId('feature-finance')).toBeInTheDocument();
    expect(window.location.hash).toBe('#finance');
  });

  it('opens MÔRA globally (toggle and ⌘J) with module context', async () => {
    renderShell();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Hauptnavigation' })).getByRole('button', { name: 'Post' }));
    await screen.findByTestId('feature-post');
    act(() => { fireEvent.keyDown(window, { key: 'j', metaKey: true }); });
    const panel = await screen.findByTestId('mora-stage');
    expect(panel).toHaveTextContent('Bei: Post');
    expect(panel).toHaveTextContent('nur mit Bestätigung');
  });

  it('command palette (⌘K) lists features and legacy apps', async () => {
    renderShell();
    act(() => { fireEvent.keyDown(window, { key: 'k', ctrlKey: true }); });
    const input = await screen.findByLabelText('Suchen oder Befehl');
    fireEvent.change(input, { target: { value: 'scanner' } });
    await waitFor(() => expect(screen.getByRole('option', { name: /Scanner/ })).toBeInTheDocument());
    expect(screen.getByRole('option', { name: /MÔRA fragen/ })).toBeInTheDocument();
    const option = screen.getByRole('option', { name: /Scanner/ });
    option.focus();
    fireEvent.keyDown(option, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Befehle' })).toBeNull();
  });

  it('hides Finance, Labs and the classic surface from a customer company', () => {
    useSessionStore.setState({ user: { id: 'u3', name: 'Lea', role: 'owner', tenant_id: 'tenant-beispiel-lea' } as any });
    renderShell();
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    expect(within(nav).queryByRole('button', { name: 'Finance' })).toBeNull();
    expect(within(nav).queryByRole('button', { name: 'Labs & System' })).toBeNull();
    expect(screen.queryByTestId('legacy-shell-link')).toBeNull();
    expect(screen.queryByTestId('os-small-notice')).toBeNull();
  });

  it('hides Finance for roles without permission', () => {
    useSessionStore.setState({ user: { id: 'u2', name: 'M', role: 'member', tenant_id: 't1' } as any });
    renderShell();
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    expect(within(nav).queryByRole('button', { name: 'Finance' })).toBeNull();
  });

  it('labels the local preview clearly', () => {
    renderShell(true);
    expect(screen.getByTestId('os-preview-banner')).toHaveTextContent('keine echten Daten');
  });
});
