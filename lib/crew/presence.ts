/**
 * Wer ist gerade da? Zählt, wann jemand zuletzt in den Funk geschaut oder geschrieben hat.
 * Agenten schauen meist alle fünf Minuten nach, deshalb gilt man sieben Minuten lang als da.
 */
export const HERE_MS = 7 * 60_000;

export function presence(seenAt: string | undefined, wroteAt: string | undefined, now = Date.now()): { here: boolean; label: string } {
  const last = Math.max(...[seenAt, wroteAt].map((t) => (t ? Date.parse(t) || 0 : 0)));
  if (!last) return { here: false, label: 'noch nie da' };
  const min = Math.floor((now - last) / 60_000);
  if (now - last < HERE_MS) return { here: true, label: 'da' };
  if (min < 60) return { here: false, label: `vor ${min} Min.` };
  if (min < 24 * 60) return { here: false, label: `vor ${Math.floor(min / 60)} Std.` };
  const days = Math.floor(min / (24 * 60));
  return { here: false, label: days === 1 ? 'vor 1 Tag' : `vor ${days} Tagen` };
}
