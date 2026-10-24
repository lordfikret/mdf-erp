"use client";

import * as React from 'react';

export function fittedFontSize(available: number, natural: number, maximum: number) {
  if (available <= 0 || natural <= 0) return maximum;
  return Math.min(maximum, Math.max(1, maximum * Math.max(1, available - 1) / natural));
}

/** Fit the actual rendered text, including after a phone rotation or font load. */
export function FitSingleLineText({ children, maximum = 14 }: { children: string; maximum?: number }) {
  const container = React.useRef<HTMLSpanElement>(null);
  const text = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    const outer = container.current;
    const inner = text.current;
    if (!outer || !inner) return;
    let disposed = false;
    const fit = () => {
      if (disposed || !outer.clientWidth) return;
      inner.style.fontSize = `${maximum}px`;
      inner.style.fontSize = `${fittedFontSize(outer.clientWidth, inner.getBoundingClientRect().width, maximum)}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(outer);
    void document.fonts?.ready.then(fit);
    return () => { disposed = true; observer.disconnect(); };
  }, [children, maximum]);
  return <span ref={container} title={children} className="block min-w-0 flex-1 overflow-hidden whitespace-nowrap"><span ref={text} className="inline-block whitespace-nowrap" style={{ fontSize: maximum }}>{children}</span></span>;
}
