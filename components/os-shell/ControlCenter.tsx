'use client';
import React from 'react';
import { BookOpen, Compass, Home, MessageCircle, Settings, Timer, X, type LucideIcon } from 'lucide-react';
import { Status, Text } from '@/components/os-kit';
import { useWorld } from '@/lib/lea/useWorld';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { SCENES } from '@/lib/os-prototype/scene';
import { usePhase } from '@/lib/os-prototype/usePhase';
import { MusicPanel } from './MusicPanel';
import { PLANET_LOOKS, usePlanetLook } from '@/lib/os-prototype/planetLook';
import { DEMO_SECONDS, useSkyDemo } from '@/lib/os-prototype/skyClock';

/**
 * Aus dem Legacy-OS übernommen (Dock › Control Center): Live-Kontext, Szene
 * nach Tageszeit, MÔRA-Laufzeit, Sprungziele und Focus Mode. Verbessert:
 * ehrlicher Laufzeit-Status aus dem CORE-Health-Check, Escape schließt,
 * große Touch-Ziele, keine Hover-Abhängigkeit.
 */
export function ControlCenter({ onWorld, onClose, navigate, online, org, demo }: { onWorld?: () => void; onClose: () => void; navigate: (id: string) => void; online: boolean; org: string; demo: boolean }) {
  const { phase, auto } = usePhase();
  const demoFrom = useSkyDemo((s) => s.demoFrom);
  const planetLook = usePlanetLook((s) => s.look);
  const world = useWorld();
  const scene = SCENES.find((x) => x.id === phase) ?? SCENES[1];
  const focusUntil = useOsShellStore((s) => s.focusUntil);
  const audioOn = useOsShellStore((s) => s.audioOn);
  const go = (id: string) => { navigate(id); onClose(); };
  const links: Array<[string, string, string, LucideIcon]> = [
    ['today', 'Heute', 'Zurück auf die zentrale Oberfläche.', Home],
    ['universe', 'Universe', 'Abteilungen als Planeten, Zusammenhänge im Raum.', Compass],
    ['knowledge', 'Wissen', 'Direkt in Dokumente und Strukturen einsteigen.', BookOpen],
    ['mora', 'MÔRA', 'Direkt in den Dialog springen.', MessageCircle],
    ['settings', 'Einstellungen', 'Quellen, Darstellung und Daten.', Settings],
  ];
  return (
    <div className="os-dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Control Center" className="os-dialog os-cc" data-testid="control-center">
        <div className="os-cc__head">
          <div><span className="os-cc__chip">Control Center</span><Text variant="title" as="div" className="mt-2">{org}</Text><Text variant="eyebrow">Universe / bereit</Text></div>
          <button type="button" className="os-cc__close" onClick={onClose} aria-label="Schließen" autoFocus><X size={16} /></button>
        </div>
        <div className="os-cc__grid">
          <section className="os-cc__card os-cc__card--wide">
            {onWorld && <button type="button" className="os-button" onClick={()=>{onClose();onWorld();}}>Meine Arbeitswelt öffnen →</button>}
            <Text variant="eyebrow">Live-Kontext</Text>
            <Text variant="title" as="div" className="mt-2">{org}</Text>
            <Text className="mt-1">Diese lokale Instanz arbeitet mit genau einer aktiven Organisation. Von hier gehst du direkt in Abteilungen und Struktur.</Text>
            <div className="os-cc__pills">{world.enabled && !world.loading ? <span>{world.planets.length} Planeten</span> : null}{demo ? <span>Beispiel</span> : null}</div>
          </section>
          <section className="os-cc__card">
            <Text variant="eyebrow">{demoFrom ? 'Szene · Zeitraffer' : auto ? 'Szene · folgt der Uhr' : 'Szene · fest'}</Text>
            <div className="os-cc__scenes">
              {SCENES.map((s) => (
                <button key={s.id} type="button" className="os-cc__scene" data-testid={`cc-scene-${s.id}`} data-active={s.id === scene.id ? 'true' : undefined} aria-pressed={!auto && s.id === scene.id}
                  onClick={() => { useSkyDemo.getState().stopDemo(); useOsShellStore.getState().setPhaseOverride(!auto && s.id === scene.id ? null : s.id); }}>
                  <b>{s.label}</b><span>{s.range}</span>
                </button>
              ))}
            </div>
            <div className="os-cc__pills">
              <button type="button" className="os-cc__focus" data-testid="cc-scene-auto" aria-pressed={auto && !demoFrom}
                onClick={() => { useSkyDemo.getState().stopDemo(); useOsShellStore.getState().setPhaseOverride(null); }}>Nach Uhrzeit</button>
              <button type="button" className="os-cc__focus" data-testid="cc-timelapse" aria-pressed={!!demoFrom}
                onClick={() => {
                  if (demoFrom) { useSkyDemo.getState().stopDemo(); return; }
                  useOsShellStore.getState().setPhaseOverride(null);
                  useSkyDemo.getState().startDemo();
                  if (!audioOn) useOsShellStore.getState().setAudioOn(true);
                }}>{demoFrom ? 'Zeitraffer stoppen' : `Ganzer Tag in ${Math.round(DEMO_SECONDS / 60 * 10) / 10} min ▸`}</button>
            </div>
          </section>
          <section className="os-cc__card">
            <Text variant="eyebrow">MÔRA-Laufzeit</Text>
            <div className="mt-2"><Status tone={online ? 'safe' : 'warning'}>{online ? 'CORE erreichbar' : 'MÔRA offline · kein Antwortpfad'}</Status></div>
            <Text variant="eyebrow" className="mt-4">Focus Mode</Text>
            <button type="button" className="os-cc__focus" data-testid="focus-toggle" onClick={() => useOsShellStore.getState().setFocusUntil(focusUntil ? null : Date.now() + 25 * 60_000)}>
              <Timer size={14} aria-hidden /> {focusUntil ? 'Focus beenden' : 'Focus · 25 min'}
            </button>
          </section>
          <section className="os-cc__card os-cc__card--wide" data-testid="cc-planets">
            <Text variant="eyebrow">Planeten</Text>
            <div className="os-cc__scenes cc-looks">
              {PLANET_LOOKS.map((l) => (
                <button key={l.id} type="button" className="os-cc__scene" data-active={planetLook === l.id ? 'true' : undefined} aria-pressed={planetLook === l.id}
                  data-testid={`cc-planets-${l.id}`} onClick={() => usePlanetLook.getState().setLook(l.id)}>
                  <i className="cc-looks__swatch" data-look={l.id} aria-hidden /><b>{l.label}</b><span>{l.hint}</span>
                </button>
              ))}
            </div>
          </section>
          <MusicPanel />
          {links.map(([id, t, d, Icon]) => (
            <button key={id} type="button" className="os-cc__link" onClick={() => go(id)}><Icon size={16} /><b>{t}</b><span>{d}</span></button>
          ))}
        </div>
      </div>
    </div>
  );
}
