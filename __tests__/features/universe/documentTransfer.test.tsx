import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { DocumentTransfer, TransferDestinations } from '@/features/universe/ui/DocumentTransfer';
let mockCompany = 'a';
jest.mock('@/lib/demo/demoSourceGuard', () => ({ usePersonalSourceKey: () => 'a' }));
jest.mock('@/lib/demo/demoStore', () => ({ useScopeCompanyId: () => mockCompany }));
const renderTransfer = () => <>
  <button draggable data-file-id="x" title="Angebot">Dokument</button>
  <button data-planet-key="d" data-planet-name="Design">Abteilung</button>
  <button data-drop-mail="m2">Post</button>
  <DocumentTransfer mail={[{ id: 'm1', subject: 'Frage' }, { id: 'm2', subject:'Frage' }]} />
</>;
const transfer = (name:string) => {
  const dataTransfer = { setData:jest.fn() };
  fireEvent.dragStart(screen.getByText('Dokument'), { dataTransfer });
  expect(dataTransfer.setData).toHaveBeenCalledWith('application/x-saimor-document','local');
  fireEvent.drop(screen.getByRole('button', { name }), { dataTransfer });
};
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
it('keeps unsent text scoped to file, mail and company and ignores external drops', () => {
  const { rerender } = render(renderTransfer());
  fireEvent.drop(screen.getByText('Post'));
  expect(screen.queryByRole('dialog')).toBeNull();
  transfer('Post');
  expect(screen.getByRole('combobox')).toHaveValue('m2');
  fireEvent.change(screen.getByRole('textbox'), { target:{ value:'Entwurf' } });
  expect(screen.queryByRole('button', { name:'Senden' })).toBeNull();
  fireEvent.click(screen.getByText('Zurück'));
  transfer('Post');
  expect(screen.getByRole('textbox')).toHaveValue('Entwurf');
  mockCompany = 'b';
  rerender(renderTransfer());
  expect(screen.queryByRole('dialog')).toBeNull();
  transfer('Post');
  expect(screen.getByRole('textbox')).toHaveValue('');
});
it('asks before showing the document and does not create links', () => {
  render(renderTransfer());
  transfer('Abteilung');
  expect(screen.getByText('Design')).toBeVisible();
  fireEvent.click(screen.getByText('Nur anzeigen'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('Dokument')).toHaveFocus();
});
it('makes available departments accessible by keyboard when the planet overview has unmounted', () => {
  render(<>{renderTransfer()}<TransferDestinations planets={[{ id: 'ops', title: 'Betrieb' }]} /></>);
  fireEvent.keyDown(screen.getByText('Dokument'), {key:'Enter', shiftKey:true});
  fireEvent.change(screen.getByRole('combobox', {name:'Abteilung'}), { target:{ value:'ops' } });
  expect(screen.getByText('Nur anzeigen')).toBeVisible();
});
