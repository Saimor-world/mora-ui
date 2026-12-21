export const minute = 60000;
export type Session = {
  mode: 'focus' | 'break';
  total: number;
  left: number;
  end: number | null;
  minutes: number;
  rounds: number;
};
export type Action = 'pause' | 'resume' | 'extend' | 'finish' | 'break' | 'repeat' | 'stop';

export function begin(minutes: number, now: number, rounds = 0): Session {
  const total = minutes * minute;
  return { mode:'focus', total, left:total, end:now + total, minutes, rounds };
}
export function remaining(s: Session, now: number) {
  return s.end === null ? s.left : Math.max(0, Math.min(s.total, s.end - now));
}
export function change(s: Session, action: Action, now: number): Session | null {
  if (action === 'stop') return null;
  const left = remaining(s, now);
  if (!left) {
    const rounds = s.rounds + Number(s.mode === 'focus' && s.end !== null);
    if (action === 'repeat') return begin(s.minutes, now, rounds);
    if (action === 'break' && s.mode === 'focus') {
      const total = (rounds % 4 ? 5 : 15) * minute;
      return { ...s, mode:'break', total, left:total, end:now + total, rounds };
    }
    return { ...s, rounds, end:null, left:0 };
  }
  if (action === 'pause') return { ...s, left, end:null };
  if (action === 'resume' && s.end === null) return { ...s, end:now + left };
  if (action === 'extend' && s.total <= 115 * minute)
    return { ...s, left:left + 5 * minute, total:s.total + 5 * minute, end:s.end === null ? null : s.end + 5 * minute };
  return s;
}
export function restore(raw: string | null, scope: string, now: number): Session | null {
  if (!raw) return null;
  try {
    const { owner, session:s } = JSON.parse(raw);
    if (scope !== owner || !['focus','break'].includes(s.mode) ||
      ![s.total,s.left,s.minutes,s.rounds].every(Number.isSafeInteger) ||
      s.rounds < 0 || s.minutes < 1 || s.minutes > 120 || s.total < minute || s.total > 120 * minute ||
      s.left < 0 || s.left > s.total ||
      (s.end !== null && (!Number.isSafeInteger(s.end) || s.end > now + s.total))) return null;
    return change(s, 'finish', now);
  } catch { return null; }
}
export function sessionFields(session: Session | null) {
  return { session, focusUntil: session?.mode === 'focus' ? session.end : null };
}
