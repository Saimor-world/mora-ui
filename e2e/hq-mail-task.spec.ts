import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

// Serve the real /os build without local-demo mode. All business requests terminate
// in this browser fixture, including writes. No test mailbox or CORE login required.
test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
test.setTimeout(90000);

const company = 'firm-a';
const folder = 'folder-service';
const scope = { tenant_id: 'tenant', user_id: 'reader', company_id: company };
const messages = ['a', 'b'].map(id => ({
  id, company_id: company, subject: 'Termin am Dienstag', from_addr: 'atelier@example.test',
  snippet: 'Bitte prüfen', read: id === 'b',
}));
type Task = { id: string; company_id: string; department_id: string; folder_id: string; status: string;
  source: { kind: string; mail_id: string; replied_at?: string }; title: string };

type Reply = (body: Record<string, unknown>) => { status?: number; json: unknown };
async function setup(page: Page, baseURL: string, wrongSource = false, reply_to?: string, onReply?: Reply) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const local = new URL(baseURL);
  expect(['localhost', '127.0.0.1']).toContain(local.hostname);
  // A random local cookie only lets middleware render the shell. Session data comes from the fixture.
  await page.context().addCookies([{ name: 'mora_session', value: randomUUID(), url: local.origin, httpOnly: true }]);
  await page.addInitScript(() => {
    localStorage.setItem('saimor_product_tour_dismissed', '1');
    localStorage.setItem('mora.onboarding.done', '1');
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const writes: string[] = [];

  const tasks: Task[] = [];
  let running = false;
  let finished = false;
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== local.origin) return route.abort();
    if (url.pathname === '/__nextjs_original-stack-frames') return route.abort();
    const path = url.pathname.replace(/^\/api\/core/, '');
    if (req.method() !== 'GET' && req.method() !== 'HEAD') {
      writes.push(req.method() + ' ' + path);
      if (req.method() !== 'POST') return route.abort();
      if (path === '/v3/tasks') {

        const payload = req.postDataJSON();
        expect(payload).toEqual({ title: 'Rückruf planen', company_id: company,
          folder_id: folder, source: { kind: 'mail', mail_id: 'b' } });
        const task = { ...payload, status: 'backlog', id: 'task-b', department_id: 'service' };
        if (wrongSource) return route.fulfill({ json: { ...task, source: { kind: 'mail', mail_id: 'a' } } });
        tasks.push(task);
        return route.fulfill({ json: { data: task, meta: { api_version: 'v3' } } });
      }
      if (path === '/v3/mail/messages/b/reply' && onReply) return route.fulfill(onReply(req.postDataJSON()));
      if (path === '/v3/chat' && onReply) return route.fulfill({ json: { data: { reply: 'Gern, zehn Uhr passt.\nBringen Sie bitte [Unterlage] mit.', sources: [], actions: [] }, meta: { api_version: 'v3' } } });
      if (path === '/v3/tasks/task-b') {
        expect(req.postDataJSON()).toEqual({ title: 'Rückruf vereinbart' });
        tasks[0].title = req.postDataJSON().title;
        return route.fulfill({ json: tasks[0] });
      }
      if (path === '/v3/mail/messages/b/lab-draft') {
        expect(req.postDataJSON()).toEqual({ company_id: company });
        running = true;
        return route.fulfill({ status: 202, json: { mail_id: 'b', company_id: company, status: 'queued', job_id: 'job-b' } });
      }
      return route.abort();
    }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const reply = (json: unknown) => route.fulfill({ json });
    if (path === '/v3/auth/session') return reply({ ...scope, full_name: 'Marius', role: 'owner',
      active_company_id: company, active_company_name: 'Atelier', operational_state: 'operational', is_demo: false });
    if (path === '/v3/tree') return reply({ departments: [{ id: 'service', name: 'Service',
      spaces: [{ id: 'office', name: 'Büro', department_id: 'service' }] }] });
    if (path === '/v3/folders') return reply([{ id: folder, name: 'Kunden', space_id: 'office' },
      { id: 'other', name: 'Planung', space_id: 'office' }]);
    if (path === '/v3/tasks') return reply(tasks);
    if (path === '/v3/mail/messages') return reply(messages);
    if (path === '/v3/mail/messages/b/lab-draft') {
      expect(url.searchParams.get('company_id')).toBe(company);
      return reply({ mail_id: 'b', company_id: company, status: finished ? 'draft' : running ? 'running' : 'idle',
        ...(running ? { job_id: 'job-b' } : {}),
        ...(finished ? { draft_id: 'draft-b', requires_human_review: true, body: 'Ich prüfe den Termin.', reason: 'Es liegt nur eine Anfrage vor.' } : {}) });
    }
    const original = messages.find(m => path === '/v3/mail/messages/' + m.id);
    if (original) return reply({ ...original, reply_to, lab_draft_authorized: !reply_to && original.id === 'b',
      body_text: original.id === 'b' ? 'Original B · zehn Uhr' : 'Original A · acht Uhr' });
    if (path === '/v3/today') {
      const now = new Date().toISOString();
      const meta = { scope: { ...scope, level: 'company' }, complete: true, connection: 'local',
        status: 'ok', source: 'fixture', as_of: now, stale_after_seconds: 300 };
      return reply({ status: 'ok', generated_at: now, date: now.slice(0, 10), timezone: 'Europe/Berlin',
        requested_scope: scope, mail: { ...meta, items: messages, inbox_loaded: 2, sample_limit: 2 },
        calendar: { ...meta, events: [], next_event: null, count: 0, date: now.slice(0, 10) },
        nightwatch: { ...meta, open_incidents: 0, health_score: 100, incidents: [] },
        // A task without a due date need not appear in the bounded Today list.
        tasks: { ...meta, items: [], due_today: [], overdue: [], counts: { open: tasks.length, due_today: 0, overdue: 0, in_progress: 0 } } });
    }
    return reply([]);
  });
  await page.goto('/os#post');
  await expect(page.getByTestId('post-mail-row')).toHaveCount(2, { timeout: 30000 });
  const dock = page.getByRole('toolbar', { name: 'Apps' });
  await expect(dock.locator('[aria-current=page]')).toContainText('Post');
  // Vier sichtbare Apps, unabhängig davon, welche Leiste (Brücke oder Cockpit-Pille) sie zeigt.
  await expect(dock.locator('button:visible')).toHaveCount(4);
  await page.getByTestId('post-mail-row').nth(1).click();
  await expect(page.getByText('Original B · zehn Uhr')).toBeVisible();
  return { tasks, writes, errors, finish: () => { finished = true; } };
}

async function startTask(page: Page) {
  await page.getByTestId('post-linked-task-title').fill('Rückruf planen');
  await expect(page.getByTestId('post-linked-task-save')).toBeDisabled();
  await page.getByRole('combobox', { name: 'Arbeitsort' }).selectOption(folder);
  await page.screenshot({path:test.info().outputPath('mail-b-task.png')});
  await page.getByTestId('post-linked-task-save').click();
}

test('Mail B → Aufgabe → Änderung → Original → Reload → begründeter Entwurf', async ({page, baseURL}) => {
  const api = await setup(page, baseURL!);
  await startTask(page);
  // Die Aufgabe steht einmal unter der Mail und öffnet sich daneben; die Mail bleibt offen.
  const related = page.getByTestId('related-here');
  await related.getByRole('button', {name:/Rückruf planen.*Aus dieser Mail entstanden/}).click({timeout:15000});
  await expect(page.getByTestId('post-linked-work')).toHaveCount(0);
  const sheet = page.getByTestId('thing-sheet');
  await expect(sheet).toContainText('Daraus ist diese Aufgabe entstanden');
  await page.screenshot({path:test.info().outputPath('linked-task.png')});
  await sheet.getByRole('button', {name:'Bearbeiten'}).click();
  await sheet.getByLabel('Aufgabe', {exact:true}).fill('Rückruf vereinbart');
  await sheet.getByRole('button', {name:'Speichern'}).click();
  await expect.poll(() => api.tasks[0]?.title).toBe('Rückruf vereinbart');
  await expect(sheet.getByRole('heading', {name:'Rückruf vereinbart'})).toBeVisible();
  await expect(page.getByTestId('post-linked-task-title')).toHaveValue('Rückruf vereinbart');
  // Von der Aufgabe führt der belegte Bezug zurück zur Originalmail.
  await sheet.getByTestId('thing-related').getByRole('button', {name:/Termin am Dienstag/}).click();
  await sheet.getByRole('button', {name:'Öffnen und antworten'}).click();
  await expect(page.getByText('Original B · zehn Uhr')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Original B · zehn Uhr')).toBeVisible();
  await expect(related).toContainText('Rückruf vereinbart');
  await expect(page.getByTestId('post-linked-task-save')).toHaveText('Titel speichern');
  await page.getByRole('button', {name:'Entwurf im MÔRA Lab anfordern'}).click();
  await expect(page.getByText(/bereitet den Entwurf vor/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/bereitet den Entwurf vor/)).toBeVisible();
  api.finish();
  await expect(page.getByText('Ich prüfe den Termin.')).toHaveCount(1);
  await expect(page.getByText('Es liegt nur eine Anfrage vor.')).toBeVisible();
  await page.screenshot({path:test.info().outputPath('mail-b-reloaded.png')});
  expect(api.tasks).toHaveLength(1);

  expect(api.writes).toEqual(['POST /v3/tasks', 'POST /v3/tasks/task-b', 'POST /v3/mail/messages/b/lab-draft']);
  expect(api.errors).toEqual([]);
});

test('rejects a response linked to A and never transfers B’s input to A', async ({page, baseURL}) => {
  const api = await setup(page, baseURL!, true);
  await startTask(page);
  await expect(page.getByTestId('post-linked-task-error')).toBeVisible();
  await expect(page.getByTestId('post-linked-work')).toHaveCount(0);
  await page.getByTestId('post-mail-row').first().click();
  await expect(page.getByText('Original A · acht Uhr')).toBeVisible();
  await expect(page.getByTestId('post-linked-task-title')).toHaveValue('Termin am Dienstag');
  await expect(page.getByRole('button', {name:/Lab anfordern/})).toHaveCount(0);
  expect(api.writes).toEqual(['POST /v3/tasks']);
});

test('eigene Antwort aus dem Mailprogramm: Mail wartet nicht mehr, die Aufgabe bleibt offen', async ({ page }, info) => {
  const { tasks, writes, errors } = await setup(page, String(info.project.use.baseURL));
  const line = page.getByTestId('today-line'), today = () => page.getByRole('toolbar', { name: 'Apps' }).getByRole('button', { name: /^Heute/ }).click();
  await today();
  await expect(line).toContainText('2 Mails warten auf Antwort');

  tasks.push({ id: 'task-b', company_id: company, department_id: 'service', folder_id: folder, status: 'backlog', title: 'Rückruf planen',
    source: { kind: 'mail', mail_id: 'b', replied_at: new Date().toISOString() } });
  await page.reload();
  await today();
  await expect(line).toContainText('1 Mail wartet auf Antwort');
  await expect(page.getByTestId('thing-task:task-b')).toContainText('beantwortet');
  await page.getByTestId('thing-task:task-b').click();
  await expect(page.getByTestId('thing-replied')).toContainText('Du hast heute um');
  await page.screenshot({ path: info.outputPath('antwort-heute.png') });

  await page.getByRole('toolbar', { name: 'Apps' }).getByRole('button', { name: /^Post/ }).click();
  await page.getByTestId('post-mail-row').nth(1).click();
  await expect(page.getByTestId('related-replied')).toContainText('geantwortet');
  await page.screenshot({ path: info.outputPath('antwort-post.png') });
  expect({ writes, errors, status: tasks[0].status }).toEqual({ writes: [], errors: [], status: 'backlog' });
});

test('Antwort aus SAIMÔR: MÔRA schlägt vor, der Inhaber ändert, gibt frei, und die Mail wartet nicht mehr', async ({ page }, info) => {
  const sent: Record<string, unknown>[] = [];
  const api = await setup(page, String(info.project.use.baseURL), false, 'atelier@example.test', (body) => {
    sent.push(body);
    if (sent.length === 1) return { status: 409, json: { detail: { code: 'newer_mail', message: 'Inzwischen kam eine neuere Mail in diesem Gespräch.', last_id: 'a' } } };
    const sent_at = new Date().toISOString();
    api.tasks.push({ id: 'task-b', company_id: company, department_id: 'service', folder_id: folder, status: 'backlog', title: 'Termin bestätigen',
      source: { kind: 'mail', mail_id: 'b', replied_at: sent_at } });
    return { json: { data: { mail_id: 'b', sent_id: 's1', to: 'atelier@example.test', sent_at }, meta: { api_version: 'v3' } } };
  });
  await page.getByTestId('post-reply-open').click();
  await expect(page.getByTestId('post-reply-to')).toHaveText('atelier@example.test');
  await page.getByTestId('post-reply-suggest').click();
  const field = page.getByLabel('Deine Antwort'), send = page.getByTestId('post-reply-send');
  await expect(field).toHaveValue(/zehn Uhr passt/);
  await page.screenshot({ path: info.outputPath('antworten-1-vorschlag.png') });
  await send.click();
  await expect(page.getByTestId('post-reply-missing')).toContainText('[Unterlage]');
  expect(sent).toEqual([]);
  await field.fill('Gern, zehn Uhr passt.');
  await send.click();
  await expect(page.getByTestId('post-reply-problem')).toContainText('neuere Mail');
  await page.screenshot({ path: info.outputPath('antworten-2-neuere-mail.png') });
  await send.click();
  await expect(page.getByTestId('post-reply-sent')).toContainText('Gesendet an atelier@example.test');
  await expect(page.getByTestId('related-replied')).toContainText('Du hast heute um');
  await page.screenshot({ path: info.outputPath('antworten-3-gesendet.png') });
  const release = { company_id: company, to: 'atelier@example.test', body: 'Gern, zehn Uhr passt.' };
  expect(sent).toEqual([release, { ...release, last_id: 'a' }]);
  await page.getByRole('toolbar', { name: 'Apps' }).getByRole('button', { name: /^Heute/ }).click();
  await expect(page.getByTestId('today-line')).toContainText('1 Mail wartet auf Antwort');
  expect(api.errors).toEqual([]);
});
