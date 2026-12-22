'use client';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { useDemoPhase } from '@/lib/os-prototype/skyClock';
import { sceneFor } from '@/lib/os-prototype/scene';
import { boxAround, DEMO_TOUR, placeCard, type Box } from '@/lib/os-prototype/demoTour';
import { finishOnboarding, isOnboardingDone, ONBOARDING_RESTART_EVENT } from '@/lib/os-prototype/onboarding';
import './demo-tour.css';

const boxOf = (selector: string) => boxAround([...document.querySelectorAll(selector)].map((e) => e.getBoundingClientRect()));
/** So lange darf ein Ziel fehlen (Fläche lädt noch), danach geht es ohne diesen Halt weiter. */
const PATIENCE_MS = 6000;

/** Vier Hinweise am echten OS. Nichts ist gesperrt: Man kann währenddessen alles anklicken. */
export function DemoTour({ activeId, navigate }: { activeId: string; navigate: (id: string) => void }) {
  const [step, setStep] = useState<number | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const company = useSessionStore((s) => (s.user as { active_company_name?: string | null } | null)?.active_company_name ?? null);
  const phaseOverride = useOsShellStore((s) => s.phaseOverride);
  const demoPhase = useDemoPhase();
  const phase = demoPhase ?? phaseOverride ?? sceneFor(new Date()).id;
  const inUniverse = activeId === 'universe' || activeId === 'home';

  const go = useRef(navigate);
  go.current = navigate;
  useEffect(() => {
    if (!isOnboardingDone()) setStep(0);
    const restart = () => { go.current('universe'); setBox(null); setStep(0); };
    window.addEventListener(ONBOARDING_RESTART_EVENT, restart);
    return () => window.removeEventListener(ONBOARDING_RESTART_EVENT, restart);
  }, []);

  const end = useCallback(() => { finishOnboarding(); setStep(null); setBox(null); }, []);
  const next = useCallback(() => { if (step === null) return; if (step + 1 < DEMO_TOUR.length) setStep(step + 1); else end(); }, [step, end]);

  // Dem Ziel folgen: Planeten schweben, Fenster ändern ihre Größe.
  useEffect(() => {
    if (step === null || !inUniverse) { setBox(null); return; }
    let since = Date.now();
    const follow = () => {
      const found = boxOf(DEMO_TOUR[step].target);
      if (found) since = Date.now();
      else if (Date.now() - since > PATIENCE_MS) { next(); return; }
      setBox((old) => old && found && (['left', 'top', 'width', 'height'] as const).every((k) => Math.abs(old[k] - found[k]) < 3) ? old : found);
    };
    follow();
    const timer = setInterval(follow, 250);
    window.addEventListener('resize', follow);
    return () => { clearInterval(timer); window.removeEventListener('resize', follow); };
  }, [step, inUniverse, next]);

  useLayoutEffect(() => {
    const el = card.current;
    if (!box || !el) { setAt(null); return; }
    setAt(placeCard(box, { width: el.offsetWidth, height: el.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }));
  }, [box, step]);

  useEffect(() => {
    if (step === null || !box) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') end(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, box, end]);

  if (step === null || !box || !inUniverse) return null;
  const stop = DEMO_TOUR[step];
  const last = step === DEMO_TOUR.length - 1;
  return (
    <div className="dtour" data-tone={phase === 'lounge' || phase === 'night' ? 'night' : 'day'} data-testid="demo-tour" data-stop={stop.id}>
      <span className="dtour__spot" aria-hidden style={{ left: box.left - 10, top: box.top - 10, width: box.width + 20, height: box.height + 20 }} />
      <div ref={card} className="dtour__card" role="dialog" aria-labelledby="dtour-title" aria-describedby="dtour-text"
        style={at ? { left: at.left, top: at.top } : { left: 0, top: 0, visibility: 'hidden' }}>
        <button type="button" className="dtour__close" onClick={end} aria-label="Führung beenden"><X size={14} aria-hidden /></button>
        {step === 0 && company ? <small>Willkommen bei {company}</small> : null}
        <h2 id="dtour-title">{stop.title}</h2>
        <p id="dtour-text" aria-live="polite">{stop.text}</p>
        <footer>
          <span aria-label={`Hinweis ${step + 1} von ${DEMO_TOUR.length}`}>{DEMO_TOUR.map((s, i) => <i key={s.id} data-on={i === step ? 'true' : undefined} />)}</span>
          <button type="button" className="dtour__next" onClick={next} data-testid="demo-tour-next">{last ? 'Los geht’s' : 'Weiter'}</button>
        </footer>
      </div>
    </div>
  );
}
