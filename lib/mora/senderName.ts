/** Private Postfächer: Hier sagt nur der vordere Teil etwas über die Person. */
const FREEMAIL = /^(gmail|googlemail|gmx|web|outlook|hotmail|live|icloud|me|yahoo|t-online|freenet|posteo|proton|protonmail|mailbox)$/i;
const words = (s: string) => s.split(/[._+-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

/** Lesbarer Absender. Steht nur eine Adresse da, wird daraus die Firma oder die Person, nie „bestellung@…“. */
export function senderName(from: string): string {
  const named = from.match(/^\s*"?([^"<]+?)"?\s*<[^>]+>\s*$/);
  if (named && !named[1].includes('@')) return named[1];
  const address = (named?.[1] ?? from).trim().replace(/^<|>$/g, '').match(/^([^\s@]+)@([^\s@]+)$/);
  if (!address) return from.trim();
  const host = address[2].split('.'), name = host[host.length - 2] ?? host[0];
  return words(FREEMAIL.test(name) ? address[1] : name) || from;
}
