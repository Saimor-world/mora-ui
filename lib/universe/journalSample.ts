// Fixed references inside the local ship fixture. No inference from names or mail subjects.
export const journal = {
  folder: 'f-journal', task: 'ship-task-journal', planet: 'dept-studio', doc: 'ship-doc-journal',
  mail: 'ship-mail-journal', reply: 'ship-mail-journal-budget', sender: 'Lea Winter · Haus am See',
  subject: 'Sommerjournal · Acht Seiten mehr?',
  request: 'Könnt ihr das Angebot für unser Sommerjournal von 16 auf 24 Seiten erweitern? Wir möchten noch die neuen Zimmer zeigen.',
  followUp: 'Für die Gestaltung stehen uns maximal 2.800 € netto zur Verfügung. Wie viele Seiten sind dafür möglich?',
  scope: 'Konzept, Bildauswahl und Satz des Gästemagazins. Zwei Korrekturrunden und druckfertige PDF inklusive.',
  budget: 2800,
};
export const quote = (pages: number) => 2400 + 80 * (pages - 16);
export const euro = (amount: number) => amount.toLocaleString('de-DE') + ' €';
export const originalOffer = '# Sommerjournal\n\nHaus am See · Angebot A-026\n\n' + journal.scope + '\n\n16 Seiten · 2.400 € netto';
