/**
 * Herkunft eines Eintrags, wie CORE sie dem Postfach-Inhaber nennt. `mail_id` ist die Mail, aus der er entstand.
 * Kamen im selben Gespräch weitere Mails dazu, stehen alle in `mail_ids`.
 */
export interface MailSource { kind: 'mail'; mail_id: string; mail_ids?: string[] }

/** Gehört diese Mail zum Eintrag? Nur nach Kennung, nie nach Betreff. */
export function hasMail(source: { mail_id: string; mail_ids?: string[] } | null | undefined, mailId: string): boolean {
  return Boolean(mailId && source && (source.mail_id === mailId || source.mail_ids?.includes(mailId)));
}
