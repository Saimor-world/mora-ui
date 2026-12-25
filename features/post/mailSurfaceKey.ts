/** React-Schlüssel je Firma und Mail. Formular und Lab teilen sich nie denselben Schlüssel. */
export function mailSurfaceKey(kind: 'task' | 'lab', company: string, mailId: string): string {
  return `${kind}:${company}:${mailId}`;
}
