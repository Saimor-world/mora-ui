'use client';
import React, { lazy, Suspense, useEffect } from 'react';
import { GlassPanel } from '@/components/layers/GlassPanel';
import { usePaneStore } from '@/lib/store/paneStore';
import { usePersonalSourceKey } from '@/lib/demo/demoSourceGuard';
import { useNavStore } from '@/lib/store/navStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { hideDeskPost } from '@/lib/os/deskWindows';
import { osCssVariables } from '@/lib/design/osTokens';
import { FeatureBoundary } from './FeatureBoundary';
import type { FeatureSurfaceProps } from '@/features/types';

const Post = lazy(() => import('@/features/post/index'));

export function DeskPost({ active, navigate, preview }: FeatureSurfaceProps & { active:string }) {
  const pane = usePaneStore(s => s.panes.find(p => p.id === 'os-post'));
  const company = useNavStore(s => s.activeCompanyId);
  const identity = usePersonalSourceKey();
  const role = useOsShellStore(s => s.rolePreview);
  const manager = usePaneStore.getState();
  useEffect(() => {
    if (pane && active === 'post') manager.removePane(pane.id);
    else if (pane && !pane.minimized && active !== 'universe') manager.minimizePane(pane.id);
  }, [pane, active, manager]);
  if (!pane || active === 'post') return null;
  const {id,position,size,zIndex} = pane;
  return <GlassPanel paneId={id} title="Post" width={size.width} height={size.height}
    initialX={position.x} initialY={position.y} zIndex={zIndex} padding={0}
    onResize={(w,h) => manager.updatePaneSize(id,w,h)}
    onPositionChange={(x,y) => manager.updatePanePosition(id,x,y)}
    onMinimize={() => hideDeskPost()} onClose={() => hideDeskPost(true)}
    onFocus={() => manager.focusPane(id)} dimBackground={false}
    draggable resizable showCloseButton showMinimizeButton>
    <div key={JSON.stringify([identity,company,role])} className="relative h-full overflow-auto p-4 text-[color:var(--os-text)]"
      style={osCssVariables() as React.CSSProperties} data-testid="desk-post">
      <FeatureBoundary featureId="post">
        <Suspense fallback={<p role="status">Post wird geladen …</p>}>
          <Post navigate={navigate} preview={preview} windowed />
        </Suspense>
      </FeatureBoundary>
    </div>
  </GlassPanel>;
}
