import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { EntryDoor } from '@/components/auth/EntryDoor';

jest.mock('@/components/os-shell/SkyScene', () => ({ SkyScene: () => null }));

describe('EntryDoor', () => {
  it('HQ: ein Knopf, keine Demo-Firma', () => {
    const onLogin = jest.fn();
    render(<EntryDoor demo={false} text="Mit deinem Zugang in dein HQ" onLogin={onLogin} />);
    expect(screen.getByRole('heading', { name: 'Willkommen' })).toBeInTheDocument();
    expect(screen.queryByText(/Morgenrot|erfunden|Demo/)).not.toBeInTheDocument();
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(onLogin).toHaveBeenCalledTimes(1);
  });

  it('begrüßt mit dem bekannten Namen', () => {
    render(<EntryDoor demo={false} name="Marius" text="" onLogin={jest.fn()} />);
    expect(screen.getByRole('heading', { name: 'Willkommen, Marius' })).toBeInTheDocument();
  });

  it('Demo: sagt offen, dass alles erfunden ist', () => {
    render(<EntryDoor demo text="" onLogin={jest.fn()} />);
    expect(screen.getByRole('heading', { name: 'Café Morgenrot' })).toBeInTheDocument();
    expect(screen.getByText('Firma, Menschen und Zahlen sind erfunden.')).toBeInTheDocument();
  });
});
