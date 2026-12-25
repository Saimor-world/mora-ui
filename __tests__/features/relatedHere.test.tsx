import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { RelatedHere } from '@/features/board/RelatedHere';
import { useThingSheet } from '@/features/board/ThingSheet';
import { buildLinks, type Links } from '@/lib/links/links';

let links: Links | undefined;
jest.mock('@/lib/mora/useMindContext', () => ({ useMindContext: () => ({ links }) }));
const net = (n: number) => buildLinks({
  places: [{ id: 'd1', name: 'Catering', folders: [{ id: 'f1', name: 'Anfragen' }] }], mails: [{ id: 'm1', subject: 'Anfrage' }], events: [], docs: [{ id: 'n1', title: 'Menü', folder: 'f1' }], incidents: [],
  tasks: Array.from({ length: n }, (_, i) => ({ id: `t${i}`, title: `Aufgabe ${i}`, status: 'backlog', folder_id: 'f1', source: i ? null : { mail_id: 'm1' } })),
} as Parameters<typeof buildLinks>[0]);
beforeEach(() => { useThingSheet.getState().close(); });

it('zeigt an der Mail die Aufgabe daraus und öffnet sie daneben', () => {
  links = net(2); render(<RelatedHere thingKey="mail:m1" />);
  fireEvent.click(screen.getByRole('button', { name: /Aufgabe 0.*Aus dieser Mail entstanden/ }));
  expect(useThingSheet.getState().trail).toEqual(['task:t0']);
});

it('bleibt kurz: drei Einträge, der Rest über die Karte des Dokuments', () => {
  links = net(5); render(<RelatedHere thingKey="doc:n1" />);
  expect(screen.getAllByRole('button')).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'Alle 5 zeigen' }));
  expect(useThingSheet.getState().trail).toEqual(['doc:n1']);
});

it('bleibt still, solange nichts bekannt ist', () => {
  links = undefined; const { container } = render(<RelatedHere thingKey="doc:n1" />);
  expect(container).toBeEmptyDOMElement();
});
