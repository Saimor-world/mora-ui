// Questions and scenes are suggestions, never records of the active company.
export const profiles = [
  {"name":"Bäckerei","start":"Welche Vorbestellungen füllen mein erstes Backblech?","team":"Reicht die Frühschicht für den Zusatzauftrag?","places":["Backstube","Vorrat","Kühlraum"],"scene":"backstube"},
  {"name":"Konditorei","start":"Welche Tortenanfrage braucht noch ein Angebot?","team":"Welche Hochzeitstorte wartet auf die Motivfreigabe?","places":["Atelier","Kühlung","Abholung"],"scene":"werkstatt"},
  {"name":"Kaffeerösterei","start":"Für welche Sorte habe ich genug Vorbestellungen?","team":"Welche Charge fehlt für die nächste Auslieferung?","places":["Röster","Bohnenlager","Versand"],"scene":"werkstatt"},
  {"name":"Metzgerei","start":"Welche Marktbestellungen muss ich heute bündeln?","team":"Welche Filiale braucht eine Umlagerung?","places":["Produktion","Kühlung","Theke"],"scene":"werkstatt"},
  {"name":"Eismanufaktur","start":"Welche Sorten sind für den ersten Markt bestellt?","team":"Welche Verkaufsstelle wartet auf Nachschub?","places":["Labor","Tiefkühlung","Wagen"],"scene":"werkstatt"},
  {"name":"Café","start":"Welche Frühstücksanfrage kann ich noch annehmen?","team":"Wo fehlt morgen eine Schichtbesetzung?","places":["Tresen","Gastraum","Dienstplan"],"scene":"bar"},
  {"name":"Restaurant","start":"Welche Gruppe wartet auf eine Menüauswahl?","team":"Welche Buchung kollidiert mit der Saalkapazität?","places":["Küche","Saal","Pass"],"scene":"bar"},
  {"name":"Catering","start":"Welche Anfrage braucht heute einen Preis?","team":"Kann ich die zusätzlichen Gäste verbindlich zusagen?","places":["Bankett","Küche","Rampe"],"scene":"bar"},
  {"name":"Foodtruck","start":"Welcher Standplatz ist noch unbestätigt?","team":"Reicht die Fahrzeit zwischen zwei Events?","places":["Route","Vorbereitung","Verkauf"],"scene":"bar"},
  {"name":"Boutiquehotel","start":"Welche Anfrage füllt die erste freie Woche?","team":"Welche Anreise wartet noch auf Zimmerfreigabe?","places":["Empfang","Etage","Frühstück"],"scene":"bar"},
  {"name":"Elektroinstallation","start":"Welcher Besichtigung fehlt das Angebot?","team":"Welchen Einsatz blockiert ein fehlendes Bauteil?","places":["Werkbank","Lager","Baustelle"],"scene":"werkstatt"},
  {"name":"Heizungsbau","start":"Für welches Angebot fehlen Maße?","team":"Welcher Einbau wartet auf die Lieferbestätigung?","places":["Planung","Materialhof","Montage"],"scene":"werkstatt"},
  {"name":"Malerbetrieb","start":"Welcher Kunde wartet auf mein Angebot nach dem Aufmaß?","team":"Kann die Kolonne morgen anfangen?","places":["Farblager","Baustelle","Büro"],"scene":"werkstatt"},
  {"name":"Dachdeckerei","start":"Welcher Ortstermin ist noch offen?","team":"Wo fehlt vor dem Start die Gerüstbestätigung?","places":["Dachplan","Hof","Baustelle"],"scene":"werkstatt"},
  {"name":"Fliesenlegerei","start":"Welches Muster braucht eine Rückmeldung?","team":"Für welchen Auftrag fehlt die bestätigte Menge?","places":["Musterwand","Lager","Baustelle"],"scene":"werkstatt"},
  {"name":"Tischlerei","start":"Welcher Entwurf wartet auf ein Ja?","team":"Welche Zeichnung darf in die Fertigung?","places":["Zeichentisch","Werkstatt","Montage"],"scene":"werkstatt"},
  {"name":"Metallbau","start":"Welche Anfrage enthält schon alle Maße?","team":"Welcher Auftrag wartet auf externe Beschichtung?","places":["Konstruktion","Halle","Verladung"],"scene":"werkstatt"},
  {"name":"Druckerei","start":"Welches Angebot braucht eine Auflage?","team":"Welche Datei ist druckfreigegeben?","places":["Vorstufe","Presse","Versand"],"scene":"werkstatt"},
  {"name":"Textilmanufaktur","start":"Für welchen Prototyp fehlt noch Stoff?","team":"Welche Serie wartet auf das Muster?","places":["Schnitt","Nähsaal","Versand"],"scene":"werkstatt"},
  {"name":"Fahrradwerkstatt","start":"Wer wartet auf meinen Kostenvoranschlag?","team":"Welche Reparatur kann heute fertig werden?","places":["Annahme","Werkbank","Teilelager"],"scene":"kontor"},
  {"name":"Kfz-Werkstatt","start":"Welcher Termin braucht noch Fahrzeugdaten?","team":"Welche Hebebühne ist durch fehlende Freigabe blockiert?","places":["Annahme","Halle","Ersatzteile"],"scene":"kontor"},
  {"name":"Blumenhandel","start":"Welche Feier braucht ein erstes Angebot?","team":"Welche Lieferung hängt an einer fehlenden Adresse?","places":["Blumentisch","Kühlung","Tour"],"scene":"kontor"},
  {"name":"Buchhandlung","start":"Welche Vorbestellungen kann ich zusammenfassen?","team":"Welche Schulbestellung ist noch unvollständig?","places":["Ladentisch","Regal","Wareneingang"],"scene":"kontor"},
  {"name":"Modeboutique","start":"Welche Größen werden konkret angefragt?","team":"Welche Reservierung läuft heute ab?","places":["Schaufenster","Anprobe","Lager"],"scene":"kontor"},
  {"name":"Onlinehandel","start":"Was muss heute noch ins erste Paket?","team":"Welche Bestellung droht die Versandfrist zu verpassen?","places":["Shop","Packtisch","Retouren"],"scene":"kontor"},
  {"name":"Baustoffhandel","start":"Welcher Angebotsposition fehlt ein Lieferpreis?","team":"Welche Teillieferung blockiert die Baustelle?","places":["Verkauf","Hof","Disposition"],"scene":"kontor"},
  {"name":"Kurierdienst","start":"Welche Fahrt passt in meine Rücktour?","team":"Welche Abholung hat noch keinen Fahrer?","places":["Karte","Leitstelle","Übergabe"],"scene":"kontor"},
  {"name":"Umzugsunternehmen","start":"Welcher Besichtigung fehlen Fotos?","team":"Wo fehlt am Umzugstag ein Fahrzeug?","places":["Besichtigung","Fuhrpark","Einsatz"],"scene":"kontor"},
  {"name":"Lagerlogistik","start":"Welche Einlagerung ist noch nicht bestätigt?","team":"An welcher Rampe stauen sich Termine?","places":["Rampe","Regal","Leitstand"],"scene":"kontor"},
  {"name":"Softwareentwicklung","start":"Welcher Pilotkunde wartet auf die Demo?","team":"Welche Zusage blockiert die Veröffentlichung?","places":["Produkt","Testlabor","Kundenraum"],"scene":"atelier"},
  {"name":"IT-Systemhaus","start":"Welcher Erstkontakt braucht eine Bestandsaufnahme?","team":"Welche Störung wartet auf eine Entscheidung?","places":["Leitstand","Support","Projekte"],"scene":"atelier"},
  {"name":"Filmproduktion","start":"Für welches Projekt fehlt eine Drehzusage?","team":"Welcher Schnitt ist vom Kunden bestätigt?","places":["Set","Schnitt","Vorführung"],"scene":"atelier"},
  {"name":"Verlag","start":"Welches Manuskript braucht mein Feedback?","team":"Welche Freigabe fehlt vor Druckbeginn?","places":["Lektorat","Satz","Auslieferung"],"scene":"atelier"},
  {"name":"Kreativagentur","start":"Welche Anfrage kann ich heute in ein Briefing verwandeln?","team":"Welche Kundenfreigabe hält mein Team auf?","places":["Studio","Präsentation","Produktion"],"scene":"atelier"},
  {"name":"Fotostudio","start":"Welche Terminanfrage wartet auf meine Antwort?","team":"Welche Galerie fehlt für die vereinbarte Abgabe?","places":["Set","Auswahl","Galerie"],"scene":"atelier"},
  {"name":"Architekturbüro","start":"Welchem Erstgespräch fehlt ein Protokoll?","team":"Welcher Planstand wartet auf Bauherrenfreigabe?","places":["Modell","Planarchiv","Baustelle"],"scene":"atelier"},
  {"name":"Unternehmensberatung","start":"Aus welchem Gespräch wird mein erster Auftrag?","team":"Welche Kundenentscheidung blockiert den Meilenstein?","places":["Gespräch","Analyse","Projektplan"],"scene":"atelier"},
  {"name":"Übersetzungsbüro","start":"Welcher Anfrage fehlt die Ausgangsdatei?","team":"Welcher Text wartet noch auf Lektorat?","places":["Eingang","Sprachstudio","Abgabe"],"scene":"atelier"},
  {"name":"Immobilienverwaltung","start":"Welchem Objekt fehlt ein Übergabeprotokoll?","team":"Welche Reparatur wartet auf meine Freigabe?","places":["Objekt","Haustechnik","Büro"],"scene":"schreibtisch"},
  {"name":"Immobilienvermittlung","start":"Welche Anfrage führt zur ersten Besichtigung?","team":"Bei welcher Immobilie fehlen noch Unterlagen?","places":["Exposé","Besichtigung","Archiv"],"scene":"schreibtisch"},
  {"name":"Gebäudereinigung","start":"Für welches Objekt fehlt die Flächenangabe?","team":"Wo fehlt morgen der Zugang zum Objekt?","places":["Objektplan","Material","Schlüsselstelle"],"scene":"pult"},
  {"name":"Gartenpflege","start":"Welche Anfrage braucht einen Vor-Ort-Termin?","team":"Welches Team braucht morgen dieselbe Maschine?","places":["Hof","Gerätehaus","Garten"],"scene":"pult"},
  {"name":"Veranstaltungsagentur","start":"Für welchen Termin fehlt die Raumoption?","team":"Welche Option verfällt heute ohne meine Zusage?","places":["Bühne","Ablauf","Partner"],"scene":"pult"},
  {"name":"Personalvermittlung","start":"Welches Suchprofil ist noch unklar?","team":"Wo fehlt Feedback nach dem Gespräch?","places":["Briefing","Termine","Rückmeldung"],"scene":"pult"},
  {"name":"Sprachschule","start":"Welche Anmeldungen machen den ersten Kurs möglich?","team":"Welcher Kurs braucht eine Vertretung?","places":["Einstufung","Kursraum","Stundenplan"],"scene":"schreibtisch"},
  {"name":"Musikschule","start":"Welche Probestunde ist noch unbestätigt?","team":"Welches Instrumentenzimmer ist doppelt belegt?","places":["Proberaum","Bühne","Kalender"],"scene":"schreibtisch"},
  {"name":"Fitnessstudio","start":"Wer wartet auf ein Probetraining?","team":"Bei welchem Kurs ist ein Platz frei geworden?","places":["Trainingsfläche","Kursraum","Empfang"],"scene":"schreibtisch"},
  {"name":"Friseursalon","start":"Welche Anfrage passt in die erste freie Stunde?","team":"Wer kann den abgesagten Termin übernehmen?","places":["Empfang","Stühle","Farblabor"],"scene":"schreibtisch"},
  {"name":"Änderungsschneiderei","start":"Welche Anprobe braucht eine Zusage?","team":"Welches Kleid muss vor der Abholung fertig sein?","places":["Anprobe","Werkbank","Abholung"],"scene":"schreibtisch"},
  {"name":"Physiotherapiepraxis","start":"Welche organisatorische Anfrage ist offen?","team":"Welcher Behandlungsraum ist doppelt gebucht?","places":["Empfang","Raumplan","Verwaltung"],"scene":"schreibtisch"},
];

export const personal = { name: 'Eigene Arbeitswelt', start: 'Was willst du heute anstoßen?', team: 'Was wartet auf dein Ja?', places: ['Arbeitsplatz'], scene: 'schreibtisch' };
export const profileFor = (name: string) => profiles.find(p => p.name === name) ?? personal;

const aliases: Record<string, RegExp> = {
  Tischlerei: /tischler|schreiner/i, Bäckerei: /bäcker|baecker|backstube/i,
  Kreativagentur: /\b(agentur|designagentur|werbeagentur)\b/i, Café: /\bcaf[eé]/i,
  Elektroinstallation: /elektriker|elektrobetrieb/i,
};

export function suggest(text: string) {
  const lower = text.toLowerCase();
  const matches = profiles.filter(p => lower.includes(p.name.toLowerCase()) || aliases[p.name]?.test(text));
  return matches.length === 1 ? matches[0] : personal;
}

export function taskFrom(text: string) {
  const prefix = text.trim().split(/(?:[.!]\s+|\n+|\s+[–—]\s+|:\s+)/);
  if (prefix.length > 1 && /^(ich (bin|führe|habe|gründe|betreibe)|wir (sind|haben|betreiben)|mein betrieb)/i.test(prefix[0])) {
    return prefix.slice(1).join('. ').trim();
  }
  return text.trim();
}

