import React from 'react';

/** **fett** in MÔRAs Antworten als <strong>, sonst reiner Text (kein Markdown-Renderer, kein HTML). */
export function renderBold(text: string): React.ReactNode {
  const parts = text.split(/\*\*([^*\n]+)\*\*/g);
  if (parts.length === 1) return text;
  return parts.map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : <React.Fragment key={i}>{p}</React.Fragment>));
}
