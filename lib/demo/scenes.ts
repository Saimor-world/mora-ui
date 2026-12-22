/**
 * Ein Raumplan für alle Abteilungen: Tisch vorn links (Aufgaben, Post), Nische links (heute),
 * Regal hinten (Unterlagen), Tür rechts (hinaus). Jedes Bild hat denselben Aufbau, darum passen
 * dieselben Klickflächen überall. Eine neue Branche braucht nur ein Bild und eine Zeile hier.
 */
export interface Scene { img: string; today: string; shelf: string; table: string }
const at = (name: string) => `/universe/worlds/raum-${name}.webp`;
const SCENES: [RegExp, Scene][] = [
  [/catering|event/i, { img: at('catering'), today: 'Espressobar', shelf: 'Kistenregal', table: 'Planungstisch' }],
  [/einkauf|r[öo]e?ster|lager/i, { img: at('einkauf'), today: 'Röster', shelf: 'Vorratsregal', table: 'Bestelltisch' }],
  [/finanz|buchhaltung|kasse/i, { img: at('kasse'), today: 'Kasse', shelf: 'Ordnerregal', table: 'Schreibtisch' }],
  [/service|gast/i, { img: at('service'), today: 'Tresen', shelf: 'Geschirrregal', table: 'Tisch' }],
];
/** Jede andere Abteilung, egal in welcher Firma. */
const OFFICE: Scene = { img: at('buero'), today: 'Kamin', shelf: 'Bücherregal', table: 'Schreibtisch' };
export const sceneFor = (title: string): Scene => SCENES.find(([r]) => r.test(title))?.[1] ?? OFFICE;
