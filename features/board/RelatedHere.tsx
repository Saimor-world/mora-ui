'use client';
import React, { useRef } from 'react';
import { Check } from 'lucide-react';
import { repliedLine } from '@/lib/links/mailSource';
import { useMindContext } from '@/lib/mora/useMindContext';
import { KindIcon, whenOf } from './ThingDetail';
import { useThingSheet } from './ThingSheet';
import './board.css';

const SHOWN = 3;

/**
 * „Gehört dazu“ unter einer Mail oder einem Dokument: dieselben Verbindungen wie in Heute, Universe und Abteilung.
 * Ein Klick legt die Karte daneben, man bleibt beim Lesen. Ohne Verbindung steht hier nichts.
 */
export function RelatedHere({ thingKey }: { thingKey: string }) {
  const { links } = useMindContext();
  const ref = useRef<HTMLElement>(null);
  const open = useThingSheet((s) => s.open);
  const all = links?.related(thingKey) ?? [];
  if (!all.length) return null;
  const replied = repliedLine(links?.get(thingKey)?.repliedAt);
  return (
    <section ref={ref} className="related-here" aria-label="Gehört dazu" data-testid="related-here">
      {replied ? <p className="thing__replied" data-testid="related-replied"><Check size={15} aria-hidden /> {replied}</p> : null}
      <h4>Gehört dazu</h4>
      <ul>
        {all.slice(0, SHOWN).map(({ thing, reason }) => (
          <li key={thing.key}><button type="button" data-done={thing.done ? 'true' : undefined} onClick={() => open(thing.key, ref.current)}>
            <KindIcon kind={thing.kind} /><span><b>{thing.title}</b><small>{[reason, thing.done ? 'erledigt' : whenOf(thing)].filter(Boolean).join(' · ')}</small></span>
          </button></li>
        ))}
        {all.length > SHOWN ? <li><button type="button" onClick={() => open(thingKey, ref.current)}><span><b>Alle {all.length} zeigen</b></span></button></li> : null}
      </ul>
    </section>
  );
}
