'use client';
import React from 'react';
import { CloudOff, Compass, Wallet } from 'lucide-react';
import { JadeMoraMark } from '@/components/world/JadeMora';
import { Button, FailureState, Loading, SampleTag, Stack, StateView, Status, Surface, Text } from '@/components/os-kit';
import { RolePreviewBanner, RolePreviewMenu, useRolePreview } from '@/components/os-shell/RolePreview';
import { Board, useBoardView } from '@/features/board/Board';
import { AgentFeed } from '@/features/mora/ui/AgentFeed';
import { CONTRACT_LABEL } from '@/features/finance/data/contracts';
import { useFinanceSignal } from '@/features/finance/data/useFinanceSignal';
import type { TodaySourceStatus } from '@/lib/api/todayClient';
import { firstName } from '@/lib/auth/displayName';
import { useIsPhone } from '@/lib/hooks/useIsPhone';
import { useIsSaimorInternal } from '@/lib/hooks/useIsSaimorInternal';
import { universeNavigationScope, useUniverseFocus } from '@/lib/lea/universeFocus';
import { useWorld } from '@/lib/lea/useWorld';
import { useLinks } from '@/lib/links/useLinks';
import { calendarConfirmed } from '@/lib/mora/snapshotMind';
import { useMindContext } from '@/lib/mora/useMindContext';
import { greetingFor } from '@/lib/os-prototype/scene';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { useScopedToday } from '@/lib/os/useScopedToday';
import { useSessionStore } from '@/lib/store/sessionStore';
import type { FeatureSurfaceProps } from '../types';
import { MoraBriefing } from './ui/MoraBriefing';
import { OwlCard } from './ui/OwlCard';
import { PhoneHome } from './ui/PhoneHome';
import './today.css';

function greeting(phase?: 'flow' | 'build' | 'lounge' | 'night' | null, date = new Date()) {
  if (phase) return phase === 'flow' ? 'Guten Morgen' : phase === 'build' ? 'Guten Tag' : 'Guten Abend';
  return greetingFor(date).replace(/\.$/, '');
}

const unreadable = (status?: TodaySourceStatus) => status === 'disconnected' || status === 'not_synced' || status === 'unavailable';
function SourceState({ status, label }: { status: TodaySourceStatus; label: string }) {
  if (status === 'disconnected') return <StateView compact kind="not_configured" title={`${label} nicht verbunden`} copy="Docke die Quelle unter Einstellungen › Quellen an." />;
  if (status === 'not_synced') return <StateView compact kind="backend_unavailable" title={`${label} noch nicht abgeglichen`} copy="CORE gleicht diese Quelle im Hintergrund ab. Noch kein Stand – das heißt nicht, dass nichts da ist." />;
  return <StateView compact kind="backend_unavailable" title={`${label} gerade nicht verfügbar`} copy="CORE konnte diese Quelle nicht lesen. Das heißt nicht, dass nichts da ist." />;
}

/** Heute: eine Fläche für die ganze Firma. Jede Sache steht einmal da und zeigt, was dazugehört. */
export default function TodaySurface({ navigate, preview }: FeatureSurfaceProps) {
  const phaseOverride = useOsShellStore((s) => s.phaseOverride);
  const user = useSessionStore((s) => s.user);
  const userName = firstName(user) || null, hasSession = Boolean(user?.tenant_id);
  const phone = useIsPhone(), internal = useIsSaimorInternal();
  const today = useScopedToday({ backgroundRefresh: true });
  // Rollen-Vorschau: Abteilung/Mitglied sehen keine Firmen-Quellen (Mail, Feed, Agenten).
  const { role } = useRolePreview(), companyView = role === 'owner';
  const finance = useFinanceSignal();
  const snapshot = today.snapshot || null, sample = preview && !snapshot, live = !preview && hasSession;
  const world = useWorld(), mind = useMindContext(), links = useLinks(world, snapshot);

  // Dieselben Termine kommen aus zwei CORE-Antworten: Woche (world) und heute (snapshot). Fehlt die Woche,
  // gilt der bestätigte heutige Stand; ist beides nicht belegt, sagt die Fläche das, statt „frei“ zu behaupten.
  const weekStatus = world.calendar?.status;
  const calendarStatus: TodaySourceStatus = live && world.enabled && !world.loading
    ? world.calendarUnavailable && !calendarConfirmed(snapshot) ? (weekStatus === 'disconnected' || weekStatus === 'not_synced' ? weekStatus : 'unavailable') : 'ok'
    : snapshot?.calendar.status ?? 'unavailable';
  const mailStatus = snapshot?.mail.status, calendarKnown = !unreadable(calendarStatus);
  const { line } = useBoardView({ world, links, mind, calendarKnown, showMail: companyView });
  const openPlace = (planetId: string) => { useUniverseFocus.getState().show({ planetId, from: 'today', scopeKey: universeNavigationScope() }); navigate('universe'); };
  const denied = today.loadError === 'unauthorized' || today.loadError === 'forbidden';
  const waiting = (today.loading && !snapshot) || (world.enabled && world.loading);
  const askMora = (text: string) => { useOsShellStore.getState().setMoraDraft(text); useOsShellStore.getState().setMoraOpen(true); };
  const financeCard = internal || sample;

  return (
    <div className="today" data-testid="feature-today" data-role={role}>
      {phone && live ? <PhoneHome greeting={greeting(phaseOverride)} firstName={userName ?? ''} navigate={navigate} onAskMora={askMora} /> : (
        <header className="today__head">
          <JadeMoraMark size={44} />
          <div>
            <h1>{greeting(phaseOverride)}{userName ? `, ${userName}` : ''}</h1>
            <p><span>{new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</span>{waiting || !snapshot ? null : <b data-testid="today-line">{line}</b>}{sample ? <SampleTag /> : null}</p>
          </div>
          {live ? <div className="today__role"><RolePreviewBanner /><RolePreviewMenu /></div> : null}
          <button type="button" onClick={() => navigate('universe')} data-testid="today-universe-card"><Compass size={16} aria-hidden /> Zum Universe</button>
        </header>
      )}

      {!today.loading && !snapshot ? denied
        ? <FailureState kind={today.loadError === 'unauthorized' ? 'unauthenticated' : 'denied'} subject="Tagesbild: /v3/today" onRetry={() => today.refresh(true)} />
        : <div className="os-quiet-banner" role="status" data-testid="today-core-offline">
            <CloudOff size={13} aria-hidden /><span>CORE gerade nicht erreichbar – angezeigt wird nur, was belegt ist.</span>
            <button type="button" onClick={() => today.refresh(true)}>Erneut versuchen</button>
          </div> : null}

      {waiting ? <Loading lines={6} /> : denied ? null : (
        <div className="today__board" data-testid="today-now">
          <Board world={world} snapshot={snapshot} links={links} mind={mind} navigate={navigate} onOpenPlace={openPlace} showMail={companyView}
            tasksUnknown={live && world.enabled ? Boolean(world.tasksUnavailable) : false}
            calendarState={calendarKnown ? undefined : <SourceState status={calendarStatus} label="Kalender" />}
            mailState={!snapshot || unreadable(mailStatus) ? <SourceState status={mailStatus ?? 'unavailable'} label="Post" /> : undefined} />
        </div>
      )}

      {/* Nur, was belegt ist und oben nicht schon steht. */}
      <div className="today__more">
        {companyView && internal ? <OwlCard live={live} navigate={navigate} /> : null}
        {snapshot || !live ? <MoraBriefing live={live} navigate={navigate} companyView={companyView} /> : null}
        {companyView ? <AgentFeed live={live} demo={Boolean(sample)} limit={3} compact hideWhenEmpty /> : null}
        {financeCard && snapshot ? <Surface padding={5}>
          <Stack direction="row" align="center" justify="space-between" className="mb-3"><Stack direction="row" gap={2} align="center"><Wallet size={14} aria-hidden /><Text variant="eyebrow">Finance-Signal</Text></Stack><Button size="sm" variant="ghost" onClick={() => navigate('finance')}>Finance</Button></Stack>
          {finance.kind === 'value' ? <Stack gap={1}>
            <Text variant="meta">{finance.label}</Text><Text variant="title" as="div">{finance.value}</Text>
            <Stack direction="row" gap={2} wrap><Status tone={finance.truth === 'observed' ? 'safe' : 'warning'}>{finance.truth}</Status>{finance.warnings ? <Status tone="warning">{finance.warnings} Hinweis{finance.warnings === 1 ? '' : 'e'}</Status> : null}</Stack>
          </Stack> : <Stack gap={1}><Text>Kein belegter Finanzstand.</Text><Status tone="warning">{CONTRACT_LABEL[finance.state]}</Status></Stack>}
        </Surface> : null}
      </div>
    </div>
  );
}
