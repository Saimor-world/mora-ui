import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type Route } from '@playwright/test';

type CompanyId = 'company-a' | 'company-b';
type Task = {
  id: string; title: string; status: 'backlog' | 'in_progress' | 'done';
  company_id: CompanyId; assignee: string | null; department_id: string;
  source: { kind: 'mail'; mail_id: string } | null;
};

const SUBJECT = 'Reservierung Samstag';
const MAIL = {
  'company-a': { id: 'mail-a', secret: 'GEHEIM-A-1111', from: 'anna@example.test' },
  'company-b': { id: 'mail-b', secret: 'GEHEIM-B-2222', from: 'anna@example.test' },
} as const;

function envelope(data: unknown) {
  return { data, meta: { api_version: 'v3' } };
}

function today(company: CompanyId, tasks: Task[]) {
  const scope = { tenant_id: 'tenant-hq', user_id: 'user-marius', company_id: company, level: 'company' as const };
  const ok = { status: 'ok', complete: true, source: 'core', scope, connection: 'ok', as_of: '2026-12-20T12:00:00Z', stale_after_seconds: 300 };
  const items = tasks.filter(t => t.company_id === company && t.status !== 'done');
  return {
    status: 'ok', date: '2026-12-20', timezone: 'Europe/Berlin', generated_at: '2026-12-20T12:00:00Z',
    requested_scope: { tenant_id: 'tenant-hq', user_id: 'user-marius', company_id: company },
    mail: { ...ok, inbox_loaded: 2, unread_count: 2, sample_limit: 20, items: [
      { id: MAIL[company].id, subject: SUBJECT, from_addr: MAIL[company].from, snippet: MAIL[company].secret, read: false },
      { id: company === 'company-a' ? 'mail-a2' : 'mail-b2', subject: 'Zweite Nachricht', from_addr: 'mira@example.test', snippet: 'Bitte prüfen', read: false },
    ] },
    calendar: { ...ok, date: '2026-12-20', count: 0, next_event: null, events: [] },
    tasks: { ...ok, counts: { open: items.length, in_progress: 0, due_today: 0, overdue: 0 }, items, due_today: [], overdue: [] },
    nightwatch: { ...ok, open_incidents: 0, health_score: 100, incidents: [] },
  };
}

async function installCore(page: Page, state: { company: CompanyId; tasks: Task[]; lab: Record<string, string>; rejectSave: boolean }) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const local = new URL(process.env.BASE_URL || 'http://localhost:3000');
  await page.route('**/*', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== local.origin) return route.abort();
    if (!url.pathname.startsWith('/api/core/')) return request.method() === 'GET' ? route.continue() : route.abort();
    const path = url.pathname.replace(/^\/api\/core/, '');
    const method = request.method();
    const company = (url.searchParams.get('company_id') as CompanyId | null) || state.company;
    const json = (status: number, data: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(envelope(data)) });

    if (path === '/v3/auth/session') {
      return json(200, {
        user_id: 'user-marius', email: 'marius@example.test', full_name: 'Marius', role: 'owner',
        tenant_id: 'tenant-hq', active_company_id: state.company, active_company_name: state.company === 'company-a' ? 'Firma A' : 'Firma B',
        company_count: 2, operational_state: 'operational', setup_required: false,
      });
    }
    if (path === '/health' || path === '/v3/health') {
      return json(200, { status: 'ok' });
    }
    if (path.startsWith('/v3/companies')) {
      return json(200, [
        { id: 'company-a', tenant_id: 'tenant-hq', owner_id: 'user-marius', name: 'Firma A', slug: 'firma-a', is_demo: false },
        { id: 'company-b', tenant_id: 'tenant-hq', owner_id: 'user-marius', name: 'Firma B', slug: 'firma-b', is_demo: false },
      ]);
    }
    if (path === '/v3/today') return json(200, today(company, state.tasks));
    if (path === '/v3/mail/messages') {
      const mail = MAIL[company];
      return json(200, [
        { id: mail.id, subject: SUBJECT, from_addr: mail.from, snippet: mail.secret, read: false },
        { id: company === 'company-a' ? 'mail-a2' : 'mail-b2', subject: 'Zweite Nachricht', from_addr: 'mira@example.test', snippet: 'Bitte prüfen', read: false },
      ]);
    }
    const original = path.match(/^\/v3\/mail\/messages\/([^/]+)$/);
    if (original && method === 'GET') {
      const id = decodeURIComponent(original[1]);
      const mail = MAIL[company];
      if (id !== mail.id && id !== (company === 'company-a' ? 'mail-a2' : 'mail-b2')) {
        return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Message not found' }) });
      }
      const second = id.endsWith('2');
      return json(200, {
        id, company_id: company, subject: second ? 'Zweite Nachricht' : SUBJECT,
        from_addr: second ? 'mira@example.test' : mail.from,
        body_text: second ? `Text ${company}` : mail.secret,
        lab_draft_authorized: true,
      });
    }
    const lab = path.match(/^\/v3\/mail\/messages\/([^/]+)\/lab-draft$/);
    if (lab) {
      const id = decodeURIComponent(lab[1]);
      if (method === 'GET') {
        const status = state.lab[`${company}:${id}`] || 'idle';
        if (status === 'draft') return json(200, { mail_id: id, company_id: company, job_id: 'job-1', draft_id: 'draft-1', status, body: 'Gerne, Samstag passt.', reason: 'Die Mail nennt Samstag.', requires_human_review: true });
        if (status === 'failed') return json(200, { mail_id: id, company_id: company, job_id: 'job-1', status, reason: 'Der Entwurf konnte nicht erstellt werden. Bitte später erneut prüfen.' });
        return json(200, { mail_id: id, company_id: company, status });
      }
      if (method === 'POST') {
        const key = `${company}:${id}`;
        if (state.lab[key] === 'draft') return json(200, { mail_id: id, company_id: company, job_id: 'job-1', draft_id: 'draft-1', status: 'draft', body: 'Gerne, Samstag passt.', reason: 'Die Mail nennt Samstag.', requires_human_review: true });
        state.lab[key] = 'draft';
        return json(202, { mail_id: id, company_id: company, job_id: 'job-1', status: 'queued' });
      }
    }
    if (path === '/v3/tasks' && method === 'GET') {
      return json(200, state.tasks.filter(t => t.company_id === company));
    }
    if (path === '/v3/tasks' && method === 'POST') {
      const body = request.postDataJSON() as { title: string; company_id: CompanyId; source?: { kind: 'mail'; mail_id: string } };
      if (state.rejectSave) return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ detail: 'rejected' }) });
      const existing = body.source?.mail_id ? state.tasks.find(t => t.company_id === body.company_id && t.source?.mail_id === body.source?.mail_id) : null;
      if (existing) return json(200, existing);
      const created: Task = { id: `task_${body.source?.mail_id || 'new'}`, title: body.title, status: 'backlog', company_id: body.company_id, assignee: 'Marius', department_id: body.company_id === 'company-a' ? 'dept-a' : 'dept-b', source: body.source ?? null };
      state.tasks.push(created);
      return json(200, created);
    }
    const update = path.match(/^\/v3\/tasks\/([^/]+)$/);
    if (update && method === 'POST') {
      if (state.rejectSave) return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ detail: 'rejected' }) });
      const task = state.tasks.find(t => t.id === decodeURIComponent(update[1]) && t.company_id === state.company);
      if (!task) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'task not found' }) });
      const body = request.postDataJSON() as { title?: string };
      if (body.title) task.title = body.title;
      return json(200, task);
    }
    if (path.startsWith('/v3/tree')) {
      const dept = company === 'company-a'
        ? { id: 'dept-a', name: 'Empfang A', spaces: [] }
        : { id: 'dept-b', name: 'Empfang B', spaces: [] };
      return json(200, { departments: [dept] });
    }
    if (path.startsWith('/v3/folders') || path.startsWith('/v3/nodes') || path.startsWith('/v3/files')) return json(200, []);
    if (path.startsWith('/v3/calendar')) return json(200, []);
    return json(200, {});
  });
}

async function openOs(page: Page, hash = '#post') {
  await page.addInitScript(() => {
    localStorage.setItem('saimor_product_tour_dismissed', '1');
    localStorage.setItem('mora.onboarding.done', '1');
  });
  const origin = process.env.BASE_URL || 'http://localhost:3000';
  expect(['localhost', '127.0.0.1']).toContain(new URL(origin).hostname);
  await page.context().addCookies([{ name: 'mora_session', value: randomUUID(), httpOnly: true, url: origin }]);
  await page.goto('/os' + hash);
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 1180, height: 820 }]) {
  test.describe(`HQ Lab ${viewport.width}x${viewport.height}`, () => {
    test.setTimeout(90000);
    test.use({ viewport, serviceWorkers: 'block' });

    test('Mail B mit abgelehntem Speichern färbt Mail A nicht ein', async ({ page }) => {
      const state = { company: 'company-b' as CompanyId, rejectSave: true, lab: { 'company-b:mail-b': 'idle' }, tasks: [
        { id: 'task_mail_b', title: 'Reservierung B prüfen', status: 'backlog' as const, company_id: 'company-b' as const, assignee: 'Marius', department_id: 'dept-b', source: { kind: 'mail' as const, mail_id: 'mail-b' } },
      ] };
      await installCore(page, state);
      await openOs(page);
      await expect(page.getByTestId('feature-post')).toBeVisible();
      await page.getByRole('button', { name: /Reservierung Samstag von/ }).click();
      await expect(page.getByTestId('post-mail-pane')).toContainText('GEHEIM-B-2222');
      const title = page.getByTestId('post-linked-task-title');
      await title.fill('Titel nur von Mail B');
      await page.getByTestId('post-linked-task-save').click();
      await expect(page.getByTestId('post-linked-task-error')).toBeVisible();
      await page.getByRole('button', { name: /Zweite Nachricht von/ }).click();
      await expect(page.getByTestId('post-mail-pane')).toContainText('Text company-b');
      await expect(page.getByTestId('post-linked-task-title')).toHaveValue('Zweite Nachricht');
      await expect(page.getByTestId('post-linked-task-error')).toHaveCount(0);
      await expect(page.locator('input[value="Titel nur von Mail B"]')).toHaveCount(0);
    });

    test('verknüpfter Eintrag bleibt nach Bearbeiten, Original und Reload erhalten', async ({ page }) => {
      const state = { company: 'company-b' as CompanyId, rejectSave: false, lab: {}, tasks: [] as Task[] };
      await installCore(page, state);
      await openOs(page);
      await page.getByRole('button', { name: /Reservierung Samstag von/ }).click();
      await expect(page.getByTestId('post-mail-pane')).toContainText('GEHEIM-B-2222');
      await page.getByTestId('post-linked-task-title').fill('Reservierung B prüfen');
      await page.getByTestId('post-linked-task-save').click();
      await expect(page.getByText('Verknüpfter Eintrag')).toBeVisible();
      await page.getByTestId('post-linked-task-title').fill('Reservierung B bestätigt intern');
      await page.getByTestId('post-linked-task-save').click();
      await expect(page.getByTestId('post-linked-task-title')).toHaveValue('Reservierung B bestätigt intern');
      await expect(page.getByText('Zuständig: Marius')).toBeVisible();
      await page.getByTestId('related-here').getByRole('button', { name: /Reservierung B bestätigt intern/ }).click();
      const sheet = page.getByTestId('thing-sheet');
      await expect(sheet.getByRole('heading', { name: 'Reservierung B bestätigt intern' })).toBeVisible();
      await sheet.getByTestId('thing-related').getByRole('button', { name: /Daraus ist diese Aufgabe entstanden/ }).click();
      await sheet.getByRole('button', { name: 'Öffnen und antworten' }).click();
      await expect(page.getByTestId('post-mail-pane')).toContainText('GEHEIM-B-2222');
      await expect(page.getByTestId('post-linked-task-title')).toHaveValue('Reservierung B bestätigt intern');
      await page.reload();
      await expect(page.getByTestId('post-mail-pane')).toContainText('GEHEIM-B-2222');
      await expect(page.getByTestId('post-linked-task-title')).toHaveValue('Reservierung B bestätigt intern');
      await expect(page.getByTestId('post-mail-pane')).not.toContainText('GEHEIM-A-1111');
    });

    test('Firmenwechsel zeigt keine Daten der anderen Firma', async ({ page }) => {
      const state = { company: 'company-a' as CompanyId, rejectSave: false, lab: {}, tasks: [
        { id: 'task_mail_a', title: 'Nur Firma A', status: 'backlog' as const, company_id: 'company-a' as const, assignee: 'Marius', department_id: 'dept-a', source: { kind: 'mail' as const, mail_id: 'mail-a' } },
      ] };
      await installCore(page, state);
      await openOs(page);
      await page.getByRole('button', { name: /Reservierung Samstag von/ }).click();
      await expect(page.getByTestId('post-mail-pane')).toContainText('GEHEIM-A-1111');
      await expect(page.getByTestId('post-linked-task-title')).toHaveValue('Nur Firma A');
      state.company = 'company-b';
      await page.reload();
      await page.getByRole('button', { name: /Reservierung Samstag von/ }).click();
      await expect(page.getByTestId('post-mail-pane')).toContainText('GEHEIM-B-2222');
      await expect(page.getByTestId('post-mail-pane')).not.toContainText('GEHEIM-A-1111');
      await expect(page.locator('input[value="Nur Firma A"]')).toHaveCount(0);
    });

    test('MÔRA Lab zeigt den Entwurf erst nach Klick und sendet nichts', async ({ page }) => {
      const state = { company: 'company-b' as CompanyId, rejectSave: false, lab: {}, tasks: [] as Task[] };
      await installCore(page, state);
      await openOs(page);
      await page.getByRole('button', { name: /Reservierung Samstag von/ }).click();
      await expect(page.getByRole('button', { name: 'Entwurf im MÔRA Lab anfordern' })).toBeVisible();
      await expect(page.getByText('Gerne, Samstag passt.')).toHaveCount(0);
      await page.getByRole('button', { name: 'Entwurf im MÔRA Lab anfordern' }).click();
      await expect(page.getByText('Gerne, Samstag passt.')).toBeVisible();
      await expect(page.getByText('Die Mail nennt Samstag.')).toBeVisible();
      await expect(page.getByText('Nur zur Prüfung. Kein Versand.')).toBeVisible();
      await expect(page.getByRole('button', { name: /senden/i })).toHaveCount(0);
    });
  });
}
