/** Von der Kennung eines „Brauchen dich“-Eintrags zur Sache dahinter. */
const PREFIX: [string, string][] = [['s-inc-', 'incident'], ['s-mail-', 'mail'], ['s-task-', 'task'], ['s-owner-', 'task'], ['s-ev-', 'event']];
export const signalKey = (signalId: string): string | null => {
  const hit = PREFIX.find(([p]) => signalId.startsWith(p));
  return hit ? `${hit[1]}:${signalId.slice(hit[0].length)}` : null;
};
