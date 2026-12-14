'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePersonalSourceKey } from '@/lib/demo/demoSourceGuard';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import type { TodayMailItem } from '@/lib/api/todayClient';

type Props = { mail: TodayMailItem[] };
// The overview unmounts while a department is open. Keep only the available
// destination labels in the DOM, never another cache of company data.
export function TransferDestinations({ planets }: { planets: readonly { id: string; title: string }[] }) {
  return <div hidden>{planets.map(p =>
    <span key={p.id} data-transfer-planet={p.id}>{p.title}</span>)}</div>;
}

type Destination = { planet?: string; mailId?: string };
type Sheet = Destination & { file: HTMLButtonElement };
const target = '[data-drop-mail],[data-testid^="bridge-mail-"],[data-testid="bridge-post"],[data-feature="post"],[data-planet-key]';
const dropStyle: React.CSSProperties = {
  whiteSpace:'nowrap', borderRadius:'50%', background:'#fffaef', color:'#2a413b',
  padding:'18px 26px', boxShadow:'0 2px 8px #112c2845',
};
const source = 'button[draggable="true"][data-file-id]';

// Only a live internal drag can start a handoff. Never serialize a document or its ID.
export function DocumentTransfer({ mail }: Props) {
  const identity = usePersonalSourceKey();
  const company = useScopeCompanyId();
  return <ScopedTransfer key={JSON.stringify([identity, company])} mail={mail} />;
}

function ScopedTransfer({ mail }: Props) {
  const [drag, setDrag] = useState<HTMLButtonElement | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  useEffect(() => {
    let file: HTMLButtonElement | null = null;
    const start = (e: DragEvent) => {
      file = e.target instanceof Element ? e.target.closest<HTMLButtonElement>(source) : null;
      if (!file || !e.dataTransfer) return;
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('application/x-saimor-document', 'local');
      setDrag(file);
    };
    const stop = () => { file = null; setDrag(null); };
    const receive = (e: DragEvent) => {
      if (!file?.isConnected || !file.dataset.fileId || !(e.target instanceof Element)) return;
      const to = e.target.closest<HTMLElement>(target);
      if (!to) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type !== 'drop') return;
      const mailId = to.dataset.dropMail || to.dataset.testid?.match(/^bridge-mail-(.+)$/)?.[1];
      setSheet({ file, planet: to.dataset.planetName || to.dataset.planetKey, mailId });
      stop();
    };
    const keyboard = (e: KeyboardEvent) => {
      if (!e.shiftKey || e.key !== 'Enter' || !(e.target instanceof HTMLButtonElement) || !e.target.matches(source)) return;
      e.preventDefault();
      setSheet({ file: e.target });
    };
    const touchMenu = (e: MouseEvent) => {
      const button = e.target instanceof Element ? e.target.closest<HTMLButtonElement>(source) : null;
      if (!button) return;
      e.preventDefault();
      setSheet({ file: button });
    };
    document.addEventListener('contextmenu', touchMenu, true);
    document.addEventListener('keydown', keyboard, true);
    document.addEventListener('dragstart', start, true);
    document.addEventListener('dragover', receive, true);
    document.addEventListener('drop', receive, true);
    document.addEventListener('dragend', stop, true);
    return () => {
      document.removeEventListener('contextmenu', touchMenu, true);
      document.removeEventListener('keydown', keyboard, true);
      document.removeEventListener('dragstart', start, true);
      document.removeEventListener('dragover', receive, true);
      document.removeEventListener('drop', receive, true);
      document.removeEventListener('dragend', stop, true);
    };
  }, []);

  useEffect(() => {
    if (!sheet || !dialog.current) return;
    if (!dialog.current.open) dialog.current.showModal();
  }, [sheet]);

  const destinations = drag || sheet ? Array.from(document.querySelectorAll<HTMLElement>('[data-transfer-planet]')) : [];
  if (drag) return createPortal(
    <div style={{ position:'fixed', zIndex:2147483646, bottom:'8vh', left:'50%', transform:'translateX(-50%)', display:'flex', gap:10, maxWidth:'95vw', overflowX:'auto', padding:8 }}>
      <span data-feature="post" style={dropStyle}>Post</span>
      {destinations.map(p => <span key={p.dataset.transferPlanet} style={dropStyle}
        data-planet-key={p.dataset.transferPlanet} data-planet-name={p.textContent || ''}>{p.textContent}</span>)}
    </div>, document.body);
  if (!sheet) return null;
  const selected = mail.find(m => m.id === sheet.mailId);
  const key = JSON.stringify([sheet.file.dataset.fileId, selected?.id]);
  const close = () => { dialog.current?.close(); setSheet(null); sheet.file.focus(); };
  return createPortal(
    <dialog ref={dialog} data-ws-pop="" aria-labelledby="transfer-title" onCancel={e => { e.preventDefault(); close(); }}
      style={{ margin:'auto', width:'min(440px,94vw)', maxHeight:'85dvh', overflow:'auto', background:'#fcf8ee', color:'#253b34', padding:'30px', borderRadius:'48px 66px 44px 55px', border:0, boxShadow:'0 14px 80px #102e303a' }}>
      <h2 id="transfer-title" style={{ fontSize:18, overflowWrap:'anywhere' }}>{sheet.file.title || sheet.file.textContent}</h2>
      {sheet.planet ? <>
        <p>{sheet.planet}</p>
        <p>Verschieben und Verknüpfen sind hier noch nicht verfügbar.</p>
        <button type="button" onClick={() => { close(); if (sheet.file.isConnected) sheet.file.click(); }}>Nur anzeigen</button>
      </> : <>
        {destinations.length > 0 && !sheet.mailId && <label>Abteilung
          <select value="" style={{ display:'block', width:'100%', padding:8, marginBlock:10, borderRadius:22 }}
            onChange={e => setSheet({ ...sheet, planet:e.target.selectedOptions[0].textContent || undefined })}>
            <option value="" disabled>Abteilung wählen</option>
            {destinations.map(p => <option key={p.dataset.transferPlanet} value={p.dataset.transferPlanet}>{p.textContent}</option>)}
          </select>
        </label>}
        <label>Antwort auf
          <select value={selected?.id ?? ''} style={{ display:'block', width:'100%', padding:8, marginBlock:10, borderRadius:22 }}
            onChange={e => setSheet({ ...sheet, mailId:e.target.value })}>
            <option value="">{sheet.mailId ? 'Nachricht nicht verfügbar' : 'Nachricht wählen'}</option>
            {mail.map(m => <option key={m.id} value={m.id}>{[m.from_addr || m.from, m.subject, m.received_at || m.date].filter(Boolean).join(' · ') || m.id}</option>)}
          </select>
        </label>
        {selected ? <>
          <textarea aria-label="Antwortentwurf" placeholder="Antwort schreiben" rows={5} style={{ width:'100%', padding:18, borderRadius:26 }}
            value={drafts[key] ?? ''} onChange={e => setDrafts({ ...drafts, [key]:e.target.value })}/>
          <p>Dokument als Anhang vorgemerkt. Nur in dieser Sitzung. Kein Upload oder Versand.</p>
        </> : !mail.length ? <p>Keine Nachrichten verfügbar.</p> : null}
      </>}
      <button type="button" style={{ marginTop:14, padding:'10px 24px', background:'#254840', color:'white', borderRadius:'50%' }} onClick={close}>Zurück</button>
    </dialog>, document.body);
}
