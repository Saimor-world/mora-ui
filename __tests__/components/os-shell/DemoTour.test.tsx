import { act, fireEvent, render, screen } from '@testing-library/react';
import { DemoTour } from '@/components/os-shell/DemoTour';
import { boxAround, DEMO_TOUR, isDemoEntry, placeCard } from '@/lib/os-prototype/demoTour';
import { isOnboardingDone, requestOnboarding } from '@/lib/os-prototype/onboarding';

const rect = { left: 100, top: 500, width: 200, height: 50, right: 300, bottom: 550, x: 100, y: 500, toJSON: () => ({}) } as DOMRect;
const targets = (skip: string[] = []) => {
  document.body.insertAdjacentHTML('beforeend', '<div id="ziele"><i class="ck-planet"></i><i data-testid="deck-needs"></i><i data-testid="deck-ask"></i><i class="cdeck__pill"></i></div>');
  skip.forEach((s) => document.querySelector(s)!.remove());
};
beforeEach(() => { jest.useFakeTimers(); localStorage.clear(); jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect); });
afterEach(() => { document.getElementById('ziele')?.remove(); jest.useRealTimers(); jest.restoreAllMocks(); });
const tour = (activeId = 'universe', navigate = jest.fn()) => { render(<DemoTour activeId={activeId} navigate={navigate} />); return navigate; };

test('führt durch vier Halte und merkt sich das Ende', () => {
  targets(); tour();
  for (const stop of DEMO_TOUR) {
    expect(screen.getByRole('dialog', { name: stop.title })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('demo-tour-next'));
  }
  expect(screen.queryByTestId('demo-tour')).toBeNull();
  expect(isOnboardingDone()).toBe(true);
});

test('Escape beendet sie, die Einstellungen starten sie wieder im Universe', () => {
  targets(); const navigate = tour();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByTestId('demo-tour')).toBeNull();
  act(() => requestOnboarding());
  expect(navigate).toHaveBeenCalledWith('universe');
  expect(screen.getByTestId('demo-tour')).toHaveAttribute('data-stop', 'planeten');
});

test('ein fehlendes Ziel wird übersprungen, statt ins Leere zu zeigen', () => {
  targets(['.ck-planet']); tour();
  expect(screen.queryByTestId('demo-tour')).toBeNull();
  act(() => { jest.advanceTimersByTime(7000); });
  expect(screen.getByTestId('demo-tour')).toHaveAttribute('data-stop', 'brauchen');
});

test('außerhalb des Universe bleibt sie still', () => { targets(); tour('post'); expect(screen.queryByTestId('demo-tour')).toBeNull(); });

test('gilt nur für die Demo, nie für das OS einer echten Firma', () => {
  const user = { role: 'owner', tenant_id: 'tenant-firma' };
  expect(isDemoEntry('demo.saimor.xyz', user)).toBe(true);
  for (const host of ['owner.saimor.xyz', 'hq.saimor.world', 'demo.saimor.xyz.example.com']) expect(isDemoEntry(host, user)).toBe(false);
  expect(isDemoEntry('owner.saimor.xyz', { ...user, is_demo: true })).toBe(true);
});

test('die Karte bleibt im Bild', () => {
  const card = { width: 340, height: 200 }, view = { width: 1024, height: 768 };
  for (const t of [{ left: 0, top: 700, width: 60, height: 40 }, { left: 900, top: 10, width: 100, height: 40 }, { left: 100, top: 60, width: 500, height: 600 }, { left: 0, top: 0, width: 1024, height: 768 }]) {
    const p = placeCard(t, card, view);
    expect(p.left).toBeGreaterThanOrEqual(16); expect(p.top).toBeGreaterThanOrEqual(16);
    expect(p.left + card.width).toBeLessThanOrEqual(1008); expect(p.top + card.height).toBeLessThanOrEqual(752);
  }
  expect(boxAround([{ left: 0, top: 0, width: 0, height: 0 }])).toBeNull();
});
