import { caseTrail } from '@/lib/demo/caseTrail';

const places = ['Events & Catering', 'Küche & Backstube', 'Einkauf & Rösterei', 'Buchhaltung & Finanzen'].map((title, i) => ({ id: `d${i}`, title }));
const task = (id: string, title: string, department_id: string, mail_id?: string) => ({ id, title, status: 'backlog', department_id, source: mail_id ? { mail_id } : null });

describe('caseTrail', () => {
  it('verwechselt eine andere Anfrage mit 40 Gästen nicht mit dem Vorgang', () => {
    expect(caseTrail(places, [task('x', 'Hochzeit Meyer 40 Gäste', 'd0')], [{ id: 'm', subject: 'Feier für 40 Personen', from: 'Meyer' }], [])).toEqual([]);
  });
  it('erkennt den Vorgang an der Kennung der Aufgabe', () => {
    expect(caseTrail(places, [task('morgenrot-task-nordbahnhof-kueche', 'Zutaten prüfen', 'd1')], [], [])[1].task?.title).toBe('Zutaten prüfen');
  });
  it('erkennt ihn an der verknüpften Anfrage, auch mit angehängtem Konto', () => {
    const mails = [{ id: 'm1', subject: 'Catering für 40 Personen', from: 'anfrage@studio-nordbahnhof.demo' }, { id: 'm10', subject: 'Feier', from: 'Meyer' }];
    const trail = caseTrail(places, [task('a', 'Angebot rechnen', 'd0', 'm1-owner'), task('b', 'Kuchen', 'd1', 'm10-owner')], mails, []);
    expect(trail[0].task?.id).toBe('a');
    expect(trail[1].task).toBeNull();
  });
});
