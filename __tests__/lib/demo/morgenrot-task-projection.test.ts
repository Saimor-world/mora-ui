import { describe, expect, it } from 'vitest';
import { demoTodaySnapshot, projectMorgenrotTasks } from '@/lib/demo/morgenrot/demoToday';
import { buildCanonicalMorgenrotWorld } from '@/lib/universe/shipDepartments';
import { dayMoonsFor } from '@/lib/universe/dayMoons';

describe('local Morgenrot shared task projection', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  const snapshot = () => demoTodaySnapshot('demo-morgenrot', 'u', 't', now);
  const tasks = () => buildCanonicalMorgenrotWorld(now).tasks;

  it('uses the canonical title and department, not the conflicting demo task seed', () => {
    const result = projectMorgenrotTasks(snapshot(), tasks());
    const task = result.tasks.due_today.find(t => t.id === 'demo-t2');
    expect(task?.title).toContain('Kanzlei Weber');
    expect(task?.department_id).toBe('d-service');
    expect(dayMoonsFor(result).get('d-service')?.some(m => m.taskId === 'demo-t2')).toBe(true);
  });

  it('removes completed work from all open buckets and counts, and supports reopening', () => {
    const before = projectMorgenrotTasks(snapshot(), tasks());
    const done = tasks().map(t => t.id === 'demo-t2' ? { ...t, status: 'done' } : t);
    const after = projectMorgenrotTasks(snapshot(), done);
    expect(after.tasks.counts.open).toBe((before.tasks.counts.open ?? 0) - 1);
    expect(after.tasks.counts.due_today).toBe((before.tasks.counts.due_today ?? 0) - 1);
    expect([...after.tasks.items, ...after.tasks.due_today, ...after.tasks.overdue].some(t => t.id === 'demo-t2')).toBe(false);
    expect(dayMoonsFor(after).get('d-service')?.some(m => m.taskId === 'demo-t2')).toBe(false);
    expect(projectMorgenrotTasks(snapshot(), tasks()).tasks.due_today.some(t => t.id === 'demo-t2')).toBe(true);
  });
});
