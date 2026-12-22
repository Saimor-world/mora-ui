/**
 * Antworten in der Demo, solange dort kein Sprachmodell angeschlossen ist (Idee: Head).
 * CORE liefert dann einen Platzhalter; daraus wird eine feste Übersicht aus den Daten,
 * die das Konto selbst lesen darf. Hier steht nichts, was nicht in diesen Daten steht,
 * und eine nicht lesbare Quelle heißt „nicht lesbar“, nie „nichts da“.
 */
interface Task { title?: string; status?: string; assignee?: string | null; folder_id?: string | null; department_id?: string | null }
interface Mail { subject?: string; from?: string; from_addr?: string }
interface Dept { id?: string; name?: string }

export const DEMO_PLACEHOLDER = '[Mora KI Mock Response';

const DONE = /^(done|erledigt|closed|completed)$/i;
const TOPICS: { ask: RegExp; dept: RegExp; mail?: RegExp }[] = [
  { ask: /einkauf|r[öo]e?ster|kaffee|hafer|milch|lager|liefer|vorr[äa]t/, dept: /einkauf|r[öo]e?ster/, mail: /r[öo]e?ster|hafer|kaffee|liefer/i },
  { ask: /küche|kueche|backstube|backen|hygiene|tarek/, dept: /k[üu]e?che|backstube/ },
  { ask: /catering|event|jonas/, dept: /catering|event/, mail: /catering|event/i },
  { ask: /service|gastraum|reservierung|gäste|lena/, dept: /service|gastraum/, mail: /reservierung|bewertung/i },
  { ask: /kasse|buchhaltung|finanz|david/, dept: /kasse|buchhaltung|finanz/, mail: /rechnung|steuer|kasse/i },
  { ask: /schicht|team|urlaub|dienstplan|hannah/, dept: /team|schicht/, mail: /urlaub|schicht/i },
];

async function read<T>(url: string, headers: Headers): Promise<T[] | null> {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const data = (await res.json())?.data;
    const list = Array.isArray(data) ? data : data?.messages;
    return Array.isArray(list) ? list : null;
  } catch { return null; }
}

const taskLine = (t: Task) => `• ${t.title}${t.assignee ? ` (${t.assignee}${t.status === 'in_progress' ? ', in Arbeit' : ''})` : ''}`;
const mailLine = (m: Mail) => `• ${m.subject || 'Ohne Betreff'}${m.from || m.from_addr ? ` (${m.from || m.from_addr})` : ''}`;
const isApproval = (t: Task) => /^freigabe/i.test(t.title ?? '') || /inhaber/i.test(t.assignee ?? '');
const list = <T,>(items: T[], line: (t: T) => string, max: number) =>
  [...items.slice(0, max).map(line), ...(items.length > max ? [`… und ${items.length - max} weitere`] : [])];

export async function demoReply(message: string, base: string, headers: Headers, companyId = 'demo-morgenrot'): Promise<string> {
  const h = new Headers();
  for (const key of ['authorization', 'cookie']) { const v = headers.get(key); if (v) h.set(key, v); }
  const root = base.replace(/\/+$/, ''), company = `company_id=${encodeURIComponent(companyId)}`;
  const [tasks, mails, depts] = await Promise.all([
    read<Task>(`${root}/v3/tasks?${company}`, h), read<Mail>(`${root}/v3/mail/messages?${company}`, h), read<Dept>(`${root}/v3/departments?${company}`, h),
  ]);
  const open = tasks?.filter((t) => t.title && !DONE.test(t.status ?? '')) ?? null;
  const q = message.toLowerCase();
  const noTasks = 'Die Aufgaben kann ich gerade nicht lesen.', noMail = 'Die Post kann ich gerade nicht lesen.';

  if (/freigabe|freigeben|entscheid|brauch/.test(q)) {
    if (!open) return noTasks;
    const waiting = open.filter(isApproval);
    return waiting.length ? ['Das wartet auf deine Freigabe:', ...list(waiting, taskLine, 5)].join('\n') : 'Gerade wartet keine Freigabe auf dich.';
  }
  const topic = TOPICS.find((t) => t.ask.test(q));
  if (topic) {
    const dept = depts?.find((d) => topic.dept.test((d.name ?? '').toLowerCase()));
    const here = open?.filter((t) => (dept?.id && t.department_id === dept.id) || topic.dept.test((t.folder_id ?? '').toLowerCase())) ?? null;
    const post = topic.mail && mails ? mails.filter((m) => topic.mail!.test(m.subject ?? '')) : [];
    return [`${dept?.name ?? 'Dieser Bereich'}:`,
      ...(!here ? [noTasks] : here.length ? list(here, taskLine, 5) : ['Hier ist gerade keine Aufgabe offen.']),
      ...(post.length ? ['', 'Dazu in der Post:', ...list(post, mailLine, 3)] : [])].join('\n');
  }
  if (/post|mail|nachricht|eingang/.test(q)) {
    if (!mails) return noMail;
    return mails.length ? [`In der Post ${mails.length === 1 ? 'liegt eine Nachricht' : `liegen ${mails.length} Nachrichten`}:`, ...list(mails, mailLine, 5)].join('\n') : 'Die Post ist leer.';
  }
  const waiting = open?.filter(isApproval) ?? [];
  return ['Hier ist dein Überblick:',
    ...(!open ? [noTasks] : [
      ...(waiting.length ? ['', 'Wartet auf deine Freigabe:', ...list(waiting, taskLine, 3)] : []),
      '', open.length ? `Offene Aufgaben (${open.length}):` : 'Keine Aufgabe ist offen.', ...list(open.filter((t) => !isApproval(t)), taskLine, 4)]),
    '', mails ? `Nachrichten in der Post: ${mails.length}` : noMail,
    '', 'Frag mich gern nach einem Bereich, zum Beispiel Küche, Einkauf oder Kasse.'].join('\n');
}
