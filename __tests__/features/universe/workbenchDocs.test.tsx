import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const node = {
  id: 'n-plan', title: 'Wochenplan November', name: 'wochenplan.docx', type: 'document',
  content: '# Wochenplan November\n\nText.', updated_at: '2026-11-09T10:00:00Z', metadata: { origin: 'Word' },
};
jest.mock('@/lib/api/orgClient', () => ({ fetchNodeDetails: jest.fn(async () => node) }));
jest.mock('@/features/home/cockpit/Scene', () => ({ planetColor: () => ({}) }));
jest.mock('@/lib/queries/useNodes', () => ({ useUpdateNode: () => ({ mutate: jest.fn() }) }));
jest.mock('@/lib/lea/useDayActions', () => ({
  useDayActions: () => ({ setDone: jest.fn(), addTask: jest.fn(async () => true), update: jest.fn(), assignFolder: jest.fn() }),
}));

// eslint-disable-next-line import/first
import { FolderFileOrbit, WorkSurface, docKind, docMetaLine, docTitle } from '@/features/universe/ui/Workbench';
// eslint-disable-next-line import/first
import type { DeptWork } from '@/lib/universe/deptWork';

const moon = { id: 'f-plan', title: 'Planung', files: [] } as never;
const planet = { id: 'dept-laden', title: 'Laden', moons: [moon] } as never;
const work: DeptWork = {
  moons: new Map([['f-plan', {
    docs: [
      { id: 'n-plan', name: 'Wochenplan November', meta: 'document' },
      { id: 'n-pdf', name: 'Wochenplan November (PDF)', meta: 'pdf' },
    ],
    open: [], done: [], overdue: 0,
  }]]),
  loose: [], open: 0, overdue: 0,
};

const renderSurface = (data = work) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <WorkSurface planet={planet} moon={moon} work={data} origin={null} companyId="c" owner="Marius" onClose={() => {}} />
    </QueryClientProvider>,
  );
};

describe('Arbeitsmodus: Dokumente zeigen Titel und Art, nie den Dateinamen', () => {
  it('Art kommt aus Herkunft/Typ: Word vor Dokument, PDF aus Dateiname', () => {
    expect(docKind('document', 'Wochenplan November', node)).toBe('Word');
    expect(docKind('pdf', 'Wochenplan November (PDF)')).toBe('PDF');
    expect(docKind('note', 'Glossar')).toBe('Notiz');
  });

  it('Titel ohne angehängte Art, Kopfzeile ohne Dateiname', () => {
    expect(docTitle('Wochenplan November (PDF)', 'PDF')).toBe('Wochenplan November');
    expect(docTitle('Glossar', 'Notiz')).toBe('Glossar');
    const line = docMetaLine('Planung', 'Word', null, new Date('2026-11-09T10:00:00Z'));
    expect(line).toMatch(/^Planung · Word · 9\. Nov/);
    expect(line).not.toMatch(/docx|\.pdf/i);
  });

  it('Regal: Art als eigene Zeile; offenes Dokument: Kopf „Planung · Word · …“ ohne wochenplan.docx', async () => {
    renderSurface();
    await waitFor(() => expect(screen.getByTestId('work-doc-kind-n-plan')).toHaveTextContent('Word'));
    expect(screen.getByTestId('work-doc-kind-n-pdf')).toHaveTextContent('PDF');
    // Titel im Regal ohne doppeltes „(PDF)“
    expect(screen.getByTestId('work-doc-n-pdf')).not.toHaveTextContent('(PDF)');

    fireEvent.click(screen.getByTestId('work-doc-n-plan'));
    const meta = await screen.findByTestId('work-doc-meta');
    await waitFor(() => expect(meta).toHaveTextContent(/Planung · Word/));
    expect(meta.textContent).not.toMatch(/wochenplan\.docx|\.docx/i);
  });
});

describe('Dev-Abzeichen liegt nicht über der Dock-Uhr', () => {
  it('next.config schaltet das Next-Dev-Abzeichen ab', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const cfg = require('../../../next.config.js');
    expect(cfg.devIndicators).toBe(false);
  });
});

it('zeigt den tatsächlichen Ordnerinhalt auf Wunsch als Orbit und öffnet dieselbe Datei', async () => {
  renderSurface();
  expect(screen.queryByTestId('orbit-doc-n-plan')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Dateien im Orbit ansehen' }));
  expect(screen.getByTestId('orbit-doc-n-plan')).toBeInTheDocument();
  expect(screen.queryByTestId('work-doc-n-plan')).not.toBeInTheDocument();
  fireEvent.click(screen.getByTestId('orbit-doc-n-plan'));
  await waitFor(() => expect(screen.getByTestId('work-doc-meta')).toHaveTextContent('Planung · Word'));
});

it('begrenzt auch bei tausend Dateien den Orbit; die zweite Seite öffnet die korrekte ID', () => {
  const docs = Array.from({ length: 1000 }, (_, i) => ({ id: 'doc-' + i, name: 'Datei ' + i }));
  const onOpen = jest.fn();
  render(<FolderFileOrbit folder="Forschung" docs={docs} onOpen={onOpen} />);
  expect(screen.getAllByTestId(/^orbit-doc-/)).toHaveLength(4);
  expect(screen.getByText('1 / 250')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
  expect(screen.queryByTestId('orbit-doc-doc-0')).not.toBeInTheDocument();
  fireEvent.click(screen.getByTestId('orbit-doc-doc-4'));
  expect(onOpen).toHaveBeenCalledWith('doc-4');
  fireEvent.change(screen.getByRole('textbox', { name: 'Datei in diesem Ordner finden' }), { target: { value: '999' } });
  expect(screen.getAllByTestId(/^orbit-doc-/)).toHaveLength(1);
  expect(screen.getByTestId('orbit-doc-doc-999')).toBeInTheDocument();
});

it('kehrt mit Orbit, Entwurf und Fokus zum selben Ordner zurück', async () => {
  renderSurface();
  const draft = screen.getByTestId('work-new-title');
  fireEvent.change(draft, { target: { value: 'Nur ein Entwurf' } });
  fireEvent.click(screen.getByRole('button', { name: 'Dateien im Orbit ansehen' }));
  const file = screen.getByTestId('orbit-doc-n-plan');
  fireEvent.click(file);
  await screen.findByTestId('work-doc-meta');
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zu Planung' }));
  expect(screen.getByRole('button', { name: 'Zur Dateiliste' })).toBeVisible();
  expect(draft).toHaveValue('Nur ein Entwurf');
  expect(file).toHaveFocus();
});

it('behält Suche und Typ beim Wechsel von Liste zu Orbit und zurück zur geöffneten Datei', async () => {
  renderSurface();
  const search = screen.getByRole('textbox', { name: 'Datei in diesem Ordner finden' });
  const type = screen.getByRole('combobox', { name: 'Dateityp filtern' });
  fireEvent.change(search, { target: { value: 'November' } });
  fireEvent.change(type, { target: { value: 'PDF' } });
  expect(screen.queryByTestId('work-doc-n-plan')).not.toBeInTheDocument();
  expect(screen.getByTestId('work-doc-n-pdf')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Dateien im Orbit ansehen' }));
  const file = screen.getByTestId('orbit-doc-n-pdf');
  expect(screen.queryByTestId('orbit-doc-n-plan')).not.toBeInTheDocument();
  fireEvent.click(file);
  await screen.findByTestId('work-doc-meta');
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zu Planung' }));
  expect(file).toHaveFocus();
  expect(search).toHaveValue('November');
  expect(type).toHaveValue('PDF');
  fireEvent.click(screen.getByRole('button', { name: 'Zur Dateiliste' }));
  expect(screen.getByTestId('work-doc-n-pdf')).toBeVisible();
  expect(screen.queryByTestId('work-doc-n-plan')).not.toBeInTheDocument();
});

it('begrenzt die Dateiliste bei 100 Dokumenten und sucht über alle Seiten', () => {
  const data: DeptWork = {
    ...work,
    moons: new Map([['f-plan', {
      docs: Array.from({ length: 100 }, (_, i) => ({ id: 'bulk-' + i, name: 'Quartalsdokument ' + i, meta: 'document' })),
      open: [], done: [], overdue: 0,
    }]]),
  };
  renderSurface(data);
  expect(screen.getAllByTestId(/^work-doc-bulk-/)).toHaveLength(12);
  fireEvent.click(screen.getByRole('button', { name: 'Weitere Dateien' }));
  expect(screen.getByTestId('work-doc-bulk-12')).toBeVisible();
  fireEvent.change(screen.getByRole('textbox', { name: 'Datei in diesem Ordner finden' }), { target: { value: '99' } });
  expect(screen.getByTestId('work-doc-bulk-99')).toBeVisible();
  expect(screen.getByText('1 von 100 Dateien')).toBeVisible();
});

it('lässt beim Minimieren und Maximieren einer Datei den offenen Ordner und den Entwurf bestehen', async () => {
  renderSurface();
  const draft = screen.getByTestId('work-new-title');
  fireEvent.change(draft, {target:{value:'Noch nicht anlegen'}});
  const file = screen.getByTestId('work-doc-n-plan');
  fireEvent.click(file);
  await screen.findByTestId('work-doc-read');
  fireEvent.click(screen.getByTestId('work-doc-open'));
  expect(screen.getByTestId('work-surface')).toHaveClass('ws-surface--folio');
  fireEvent.click(screen.getByTestId('work-doc-minimize'));
  expect(draft).toBeVisible();
  expect(draft).toHaveValue('Noch nicht anlegen');
  expect(file).toHaveFocus();
  fireEvent.click(await screen.findByTestId('work-doc-restore'));
  expect(screen.getByTestId('work-surface')).toHaveClass('ws-surface--folio');
  fireEvent.click(screen.getByTestId('work-doc-close'));
  expect(draft).toHaveValue('Noch nicht anlegen');
  expect(file).toHaveFocus();
});

it('filtert nach der aufgelösten Dokumentart aus dem Regal', async () => {
  renderSurface();
  await waitFor(() => expect(screen.getByTestId('work-doc-kind-n-plan')).toHaveTextContent('Word'));
  const kind = screen.getByRole('combobox', {name:'Dateityp filtern'});
  fireEvent.change(kind, {target:{value:'Word'}});
  expect(screen.getByTestId('work-doc-n-plan')).toBeVisible();
  expect(screen.queryByTestId('work-doc-n-pdf')).toBeNull();
});
