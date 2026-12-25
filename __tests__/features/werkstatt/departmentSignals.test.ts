import { departmentSignals } from '@/features/werkstatt/model/departmentSignals';
import { demoTodaySnapshot } from '@/lib/demo/morgenrot/demoToday';

const fixture = () => demoTodaySnapshot('demo-morgenrot', 'u', 't', new Date('2026-12-01T10:00:00Z'));

it('returns only explicitly assigned objects, never another room or an unassigned item', () => {
  const snapshot = fixture();
  snapshot.mail.items.push({ id: 'unassigned', subject: 'Unassigned', read: false, department_id: null });
  snapshot.mail.items.push({ id: 'already-read', subject: 'Read', read: true, department_id: 'd-theke' });
  const result = departmentSignals(snapshot, 'demo-morgenrot', 'd-theke');
  expect(result.mails).toHaveLength(1);
  expect(result.mails[0].department_id).toBe('d-theke');
  expect(departmentSignals(snapshot, 'demo-morgenrot', 'unknown')).toEqual({ mails: [], events: [] });
});

it('does not display another company or stale and mismatched source identities', () => {
  const snapshot = fixture();
  expect(departmentSignals(snapshot, 'other-company', 'd-theke')).toEqual({ mails: [], events: [] });
  snapshot.mail.scope.user_id = 'other-user';
  expect(departmentSignals(snapshot, 'demo-morgenrot', 'd-theke').mails).toEqual([]);
  snapshot.calendar.status = 'stale';
  expect(departmentSignals(snapshot, 'demo-morgenrot', 'd-kueche').events).toEqual([]);
});

it('does not fall back to fixtures when the source is missing', () => {
  expect(departmentSignals(null, 'company-real', 'd-theke')).toEqual({ mails: [], events: [] });
});

it('rejects a synthetic snapshot even if its identity was populated with the real company', () => {
  const snapshot = demoTodaySnapshot('company-real', 'real-user', 'real-tenant');
  expect(departmentSignals(snapshot, 'company-real', 'd-theke')).toEqual({ mails: [], events: [] });
});
