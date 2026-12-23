/**
 * Jede Abteilung hat ihren eigenen Ort (Bilder: Grok). Überall gibt es dieselben vier Dinge: wo Aufgaben und Post
 * liegen, wo der heutige Tag steht, wo Unterlagen sind und wo es hinausgeht. Nur ihr Platz ist im Bild ein anderer.
 * Eine neue Branche braucht ein Bild und einen Eintrag hier.
 */
/** Umriss in Bildpunkten (1920 × 1080), tag = wo das Schild hängt. */
export interface Shape { form: string; tag: [number, number] }
export interface Scene {
  img: string; today: string; shelf: string; table: string;
  /** Auf dieser Seite geht ein Blatt auf, ohne die Schilder zu verdecken. */
  side: 'left' | 'right'; paper: [number, number];
  things: { ofen: Shape; brot: Shape; tisch: Shape }; door: Shape;
}
const at = (name: string) => `/universe/worlds/ort-${name}.webp`;
const SCENES: [RegExp, Scene][] = [
  [/catering|event/i, {
    img: at('catering'), today: 'Lieferwagen', shelf: 'Kisten', table: 'Kaffeewagen', side: 'right', paper: [1590, 850],
    things: {
      ofen: { form: '440,590 480,500 610,360 730,250 990,220 1000,740 960,840 830,840 780,730 560,770 460,700', tag: [560, 400] },
      brot: { form: '1080,440 1290,440 1310,690 1080,700', tag: [1010, 400] },
      tisch: { form: '1370,600 1480,500 1690,480 1820,600 1800,900 1390,890', tag: [1590, 440] },
    },
    door: { form: '90,680 90,200 150,60 230,90 270,220 270,680', tag: [150, 330] },
  }],
  [/einkauf|r[öo]e?ster|lager/i, {
    img: at('einkauf'), today: 'Röster', shelf: 'Vorrat', table: 'Wareneingang', side: 'right', paper: [1290, 850],
    things: {
      ofen: { form: '580,820 620,440 690,280 780,265 870,300 890,480 900,900 860,950 600,920', tag: [780, 400] },
      brot: { form: '40,820 30,690 230,670 440,680 440,790 130,830', tag: [270, 640] },
      tisch: { form: '880,1070 890,790 1060,730 1370,710 1740,770 1780,1080', tag: [1290, 640] },
    },
    door: { form: '980,700 980,470 1060,410 1130,440 1130,700', tag: [1120, 395] },
  }],
  [/finanz|buchhaltung|kasse/i, {
    img: at('kasse'), today: 'Tagesblick', shelf: 'Ordnerregal', table: 'Schreibtisch', side: 'right', paper: [1120, 830],
    things: {
      ofen: { form: '970,90 1280,90 1280,640 970,640', tag: [1020, 380] },
      brot: { form: '0,0 520,0 795,170 795,740 360,1080 0,1080', tag: [420, 480] },
      tisch: { form: '850,680 900,655 1370,655 1400,700 1390,940 850,940', tag: [1120, 600] },
    },
    door: { form: '1600,0 1920,0 1920,1080 1700,1080 1600,960', tag: [1790, 500] },
  }],
  [/service|gast/i, {
    img: at('service'), today: 'Kaffeemaschine', shelf: 'Wandregal', table: 'Tresen', side: 'left', paper: [1180, 800],
    things: {
      ofen: { form: '1030,360 1430,340 1470,480 1370,590 1060,570', tag: [1180, 395] },
      brot: { form: '1240,270 1920,140 1920,480 1480,480 1430,340 1250,330', tag: [1590, 420] },
      tisch: { form: '660,530 1040,560 1920,650 1920,1080 1120,1080 670,790', tag: [1180, 700] },
    },
    door: { form: '0,0 500,130 500,660 330,780 0,840', tag: [330, 420] },
  }],
];
/** Jede andere Abteilung, egal in welcher Firma: ein heller Raum mit rundem Tisch. */
const TEAM: Scene = {
  img: at('team'), today: 'Pinnwand', shelf: 'Fensterbank', table: 'Runder Tisch', side: 'right', paper: [1040, 850],
  things: {
    ofen: { form: '945,120 1770,65 1770,560 945,540', tag: [1020, 385] },
    brot: { form: '400,20 540,40 610,580 400,615', tag: [470, 560] },
    tisch: { form: '650,680 850,630 1290,630 1550,690 1500,770 1290,800 1290,1060 860,1050 850,780 680,740', tag: [1040, 690] },
  },
  door: { form: '0,0 150,0 150,620 0,640', tag: [120, 400] },
};
export const sceneFor = (title: string): Scene => SCENES.find(([r]) => r.test(title))?.[1] ?? TEAM;
