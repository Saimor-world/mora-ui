/**
 * Herkunft eines Eintrags, wie CORE sie dem Postfach-Inhaber nennt. `mail_id` ist die Mail, aus der er entstand.
 * Kamen im selben Gespräch weitere Mails dazu, stehen alle in `mail_ids`.
 * `replied_at` steht nur da, wenn der Inhaber zuletzt geschrieben hat, egal aus welchem Mailprogramm.
 */
export interface MailSource { kind: 'mail'; mail_id: string; mail_ids?: string[]; replied_at?: string }

/** Gehört diese Mail zum Eintrag? Nur nach Kennung, nie nach Betreff. */
export function hasMail(source: { mail_id: string; mail_ids?: string[] } | null | undefined, mailId: string): boolean {
  return Boolean(mailId && source && (source.mail_id === mailId || source.mail_ids?.includes(mailId)));
}

/** „Du hast heute um 09:12 Uhr geantwortet.“ Ohne lesbare Zeit bleibt der Tag weg, nicht die Aussage. */
export function repliedLine(repliedAt: string | null | undefined, now = new Date()): string {
  if (!repliedAt) return '';
  const at = new Date(repliedAt);
  if (Number.isNaN(at.getTime())) return 'Du hast geantwortet.';
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()) / 86_400_000);
  const day = days === 0 ? 'heute' : days === 1 ? 'gestern' : `am ${at.getDate()}.${at.getMonth() + 1}.`;
  return `Du hast ${day} um ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')} Uhr geantwortet.`;
}
