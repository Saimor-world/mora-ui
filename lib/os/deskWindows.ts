import { usePaneStore } from '@/lib/store/paneStore';

const launchers = new Map<string, HTMLElement>();
export function rememberLauncher(id: string) {
  const button = document.activeElement;
  if (button instanceof HTMLElement && button !== document.body && !button.closest('[data-pane-id="'+id+'"]')) launchers.set(id, button);
}

export function focusLauncher(id: string, fallback: string) {
  const element = launchers.get(id);
  launchers.delete(id);
  requestAnimationFrame(() => {
    (element?.isConnected && element.getClientRects().length ? element : document.querySelector<HTMLElement>(fallback))?.focus({ preventScroll: true });
  });
}

export function deskBounds(post: boolean) {
  const width = Math.min(post ? 900 : 830, Math.round(window.innerWidth * .76));
  const height = Math.min(646, window.innerHeight - 168);
  return { size: { width, height }, position: {
    x: Math.round((window.innerWidth - width) * (post ? .29 : .71)), y: post ? 55 : 82,
  }};
}

export function desktopAvailable() {
  return typeof window !== 'undefined' && window.innerWidth >= 1000 && window.innerHeight >= 640;
}

export function openDeskPost() {
  if (!desktopAvailable() || !document.querySelector('.os-shell[data-place="universe"]')) return false;
  rememberLauncher('os-post');
  usePaneStore.getState().openPane({id:'os-post', type:'mail', title:'Post', ...deskBounds(true)});
  return true;
}

export function hideDeskPost(close = false) {
  const store = usePaneStore.getState();
  if (!store.getPane('os-post')) return false;
  if (window.location.hash === '#post') window.history.replaceState(window.history.state, '', '#universe');
  if (close) store.removePane('os-post');
  else store.minimizePane('os-post');
  focusLauncher('os-post', '[data-testid="bridge-post"] button');
  return true;
}
