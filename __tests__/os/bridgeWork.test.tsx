import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { BridgeReader, EventRow, TaskCheck } from '@/components/os-shell/BridgeWork';

jest.mock('@/lib/os-prototype/legacyApps', () => ({ openLegacyApp: jest.fn() }));
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';

describe('Arbeiten auf der Brücke', () => {
  it('liest eine Nachricht und bereitet eine Antwort nur als Sitzungsentwurf vor', () => {
    const onOpen = jest.fn(), onClose = jest.fn(), fetchSpy = jest.fn();
    (global as unknown as {fetch: unknown}).fetch = fetchSpy;
    render(<BridgeReader mail={{id:'m',subject:'Angebot',from:'Lea W.',snippet:'Kannst du das bis Freitag prüfen?'}} onOpen={onOpen} onClose={onClose}/>);
    expect(screen.getByText('Kannst du das bis Freitag prüfen?')).toBeInTheDocument();
    expect(screen.getByText('Senden geschieht nur in der Post')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Antwortentwurf'),{target:{value:'Ja, bis Freitag.'}});
    expect(screen.getByText(/nur in dieser Sitzung · wird nicht gesendet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:/In der Post öffnen/}));
    expect(onOpen).toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    delete (global as unknown as {fetch?: unknown}).fetch;
  });
  it('markiert fehlenden Text ehrlich als nicht verfügbar', () => {
    render(<BridgeReader mail={{id:'m'}} onOpen={jest.fn()} onClose={jest.fn()}/>);
    expect(screen.getByText(/Der Text ist hier nicht verfügbar/)).toBeInTheDocument();
  });
  it('zeigt den Abhaken-Knopf nicht ohne Datenspeicher', () => {
    const { container } = render(<TaskCheck id="t" title="Druck" onDone={jest.fn()}/>);
    expect(container).toBeEmptyDOMElement();
  });
  it('öffnet einen Termin im Kalender', () => {
    render(<EventRow id="e" when="10:00" label="Teamrunde" date="2026-12-14"/>);
    fireEvent.click(screen.getByTestId('bridge-event-e'));
    expect(openLegacyApp).toHaveBeenCalledWith('calendar',{date:'2026-12-14'});
  });
});
