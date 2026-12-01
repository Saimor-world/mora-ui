import type { TodaySnapshot } from '@/lib/api/todayClient';
import { readableDaySource } from '@/lib/universe/dayMoons';

/** A room may display only objects explicitly assigned to that room in the current company. */
export function departmentSignals(snapshot: TodaySnapshot | null | undefined, companyId: string | null, departmentId: string) {
  if (!companyId || !snapshot || snapshot.requested_scope.company_id !== companyId) return { mails: [], events: [] };
  const fixture = companyId === 'company-local-demo' || companyId.startsWith('demo-');
  const belongs = (source: TodaySnapshot['mail'] | TodaySnapshot['calendar']) =>
    readableDaySource(source) && (fixture || !['demo', 'local-hq'].includes(source.connection)) &&
    source.scope.tenant_id === snapshot.requested_scope.tenant_id &&
    source.scope.user_id === snapshot.requested_scope.user_id &&
    source.scope.company_id === companyId;
  return {
    mails: belongs(snapshot.mail) ? snapshot.mail.items.filter(m => m.id && m.department_id === departmentId && m.read === false).slice(0, 3) : [],
    events: belongs(snapshot.calendar) ? snapshot.calendar.events.filter(e => e.id && e.department_id === departmentId && e.date === snapshot.date && !['cancelled', 'canceled', 'abgesagt'].includes((e.status ?? '').toLowerCase())).slice(0, 3) : [],
  };
}
