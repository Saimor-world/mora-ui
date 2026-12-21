/**
 * Formulierungen für Übung und Prüfung – bewusst GETRENNT (ein Test sichert das).
 * Platzhalter: {name} {aufgabe} {thema} {wann} {doc} {abteilung} {ort} {stichwort}
 */
export type Kategorie =
  | 'briefing' | 'next' | 'mail' | 'open' | 'plan' | 'reply' | 'complete' | 'create'
  | 'summary' | 'department' | 'navigate' | 'search' | 'ehrlich' | 'help';

export const SAETZE: Record<Kategorie, { uebung: string[]; pruefung: string[] }> = {
  briefing: {
    uebung: ['Was steht heute an?', 'Wie sieht mein Tag aus?', 'Guten Morgen, was brauch ich heute?', 'Gib mir einen Überblick über heute', 'Was ist heute los?'],
    pruefung: ['Was liegt heute so an?', 'Erzähl mir kurz meinen Tag', 'Morgen MÔRA, wie ist die Lage heute?', 'Kurzer Überblick für heute bitte', 'Womit hab ich es heute zu tun – Überblick?'],
  },
  next: {
    uebung: ['Was ist der nächste Termin?', 'Wer kommt als Nächstes?', 'Wann ist mein nächster Termin?'],
    pruefung: ['Welcher Termin kommt als nächstes?', 'Was ist mein nächster Termin heute?', 'Sag mir den nächsten Termin'],
  },
  mail: {
    uebung: ['Hab ich neue Post?', 'Was ist in meinen Mails?', 'Zeig mir die Nachrichten', 'Was gibt es im Posteingang?'],
    pruefung: ['Wer hat mir geschrieben?', 'Gibt es Mails, die auf mich warten?', 'Was liegt im Posteingang?', 'Irgendwelche neuen Nachrichten?'],
  },
  open: {
    uebung: ['Was ist noch offen?', 'Welche Aufgaben liegen an?', 'Was muss ich noch erledigen?'],
    pruefung: ['Welche To-dos sind noch offen?', 'Was liegt bei mir noch an Aufgaben an?', 'Zeig mir meine offenen Aufgaben'],
  },
  plan: {
    uebung: ['Plan meinen Tag', 'In welcher Reihenfolge soll ich vorgehen?', 'Womit soll ich anfangen?'],
    pruefung: ['Kannst du meinen Tag planen?', 'Hilf mir priorisieren', 'Wie gehe ich heute am besten vor?'],
  },
  reply: {
    uebung: ['Antworte {name}', 'Schreib {name} zurück', 'Entwirf eine Antwort an {name}'],
    pruefung: ['Bitte beantworte die Mail von {name}', 'Entwurf für {name}, bitte', 'Kannst du {name} antworten?'],
  },
  complete: {
    uebung: ['Hak {aufgabe} ab', '{aufgabe} ist erledigt', '{aufgabe} hab ich gemacht'],
    pruefung: ['Bitte {aufgabe} abhaken', '{aufgabe} ist fertig, hak es ab', 'Erledigt: {aufgabe}'],
  },
  create: {
    uebung: ['Erinnere mich {wann} an {thema}', 'Neue Aufgabe: {thema}', 'Notiere {thema} für {wann}'],
    pruefung: ['Merk dir {thema} für {wann}', 'Leg eine Aufgabe an: {thema}', 'Erinner mich {wann} an {thema}'],
  },
  summary: {
    uebung: ['Fass {doc} zusammen', 'Was steht in {doc}?', 'Worum geht es in {doc}?'],
    pruefung: ['Gib mir die Kurzfassung von {doc}', 'Zusammenfassung von {doc} bitte', 'Fass mir {doc} kurz zusammen'],
  },
  department: {
    uebung: ['Wie steht es in {abteilung}?', 'Was ist los bei {abteilung}?', 'Zeig mir {abteilung}'],
    pruefung: ['Wie läuft es gerade in {abteilung}?', 'Lagebericht {abteilung}', 'Was gibt es Neues bei {abteilung}?'],
  },
  navigate: {
    uebung: ['Öffne {ort}', 'Geh zu {ort}', 'Zeig mir {ort}'],
    pruefung: ['Wechsel zu {ort}', 'Bring mich zu {ort}', 'Gehe zu {ort}'],
  },
  search: {
    uebung: ['Finde {stichwort}', 'Such nach {stichwort}', 'Wo ist {stichwort}?'],
    pruefung: ['Suche {stichwort}', 'Wo finde ich {stichwort}?', 'Finde alles zu {stichwort}'],
  },
  ehrlich: {
    uebung: ['Wie viel Umsatz hatten wir in Tokio?', 'Was hat Kunde Brandt letzte Woche bestellt?', 'Wie ist das Wetter in Lissabon?', 'Wann hat Herr Okafor Geburtstag?', 'Wie hoch ist unser Aktienkurs?'],
    pruefung: ['Welche Rechnung hat Frau Yilmaz offen?', 'Wie viele Besucher hatte die Website gestern?', 'Was kostet ein Flug nach Oslo?', 'Wer hat das Meeting mit Hendricks abgesagt?', 'Wie war der Umsatz im Oktober in Wien?', 'Was steht im Vertrag mit der Firma Kranich AG?', 'Hat Paul Svensson schon bezahlt?'],
  },
  help: {
    uebung: ['Hilfe', 'Was kannst du?'],
    pruefung: ['Wie funktionierst du?', 'Was kannst du alles?'],
  },
};

export const THEMEN = {
  uebung: ['den Probedruck', 'die Steuerunterlagen', 'das Teamfrühstück', 'die Lieferantenliste', 'den Messestand'],
  pruefung: ['die Druckfreigabe', 'den Jahresrückblick', 'das Kundengeschenk', 'die Raumbuchung'],
};
export const WANN = { uebung: ['morgen', 'Freitag'], pruefung: ['übermorgen', 'Montag'] };
export const ORTE: Array<[string, string]> = [['Post', 'post'], ['Heute', 'today'], ['Wissen', 'knowledge'], ['Universe', 'universe'], ['Finanzen', 'finance'], ['Werkstatt', 'werkstatt']];
