import { openOriginalMail } from '@/features/post/originalMail';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
import type { DeskItem } from './desk';

/** Ein echtes Objekt dort öffnen, wo es hingehört. Eine Bedeutung für „Tippen“ – überall gleich. */
export function openWorkObject(o: Pick<DeskItem, 'id' | 'kind' | 'mailId' | 'date'>, onNavigate?: (id: string) => void) {
  if (o.mailId || o.kind === 'mail') openOriginalMail(o.mailId ?? o.id);
  else if (o.kind === 'event') openLegacyApp('calendar', { date: o.date });
  else if (o.kind === 'task') onNavigate?.('today');
  else if (o.kind === 'doc') openLegacyApp('document', { nodeId: o.id });
}
