'use client';
// components/preview/FitPaperFrame.tsx
// Shows the paper (an A4-wide HTML page) in an iframe. On wide screens it looks exactly as before.
// On phones the page is scaled down to fit the screen width, so nothing is cut off, with a button
// to zoom to full size and scroll sideways.

import React, { useEffect, useRef, useState } from 'react';

const PAPER_WIDTH = 800; // px the paper is laid out at (A4 plus a little room)
const WIDE_SCREEN = 780; // at or above this width the paper is shown unscaled, as before

export function FitPaperFrame({ html }: { html: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [boxWidth, setBoxWidth] = useState(PAPER_WIDTH);
  const [contentHeight, setContentHeight] = useState(1130);
  const [fullSize, setFullSize] = useState(false);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const read = () => setBoxWidth(el.clientWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const measure = () => {
    const doc = frameRef.current?.contentDocument;
    if (!doc) return;
    const h = Math.max(doc.documentElement?.scrollHeight || 0, doc.body?.scrollHeight || 0);
    if (h > 0) setContentHeight(h);
  };
  // fonts and equations finish loading a moment after the page, so measure again shortly after
  const onLoad = () => {
    measure();
    setTimeout(measure, 500);
    setTimeout(measure, 1500);
  };

  const shadow = '0 4px 20px rgba(0,0,0,0.3)';

  if (boxWidth >= WIDE_SCREEN) {
    return (
      <div ref={boxRef} style={{ width: '100%' }}>
        <div style={{ maxWidth: '800px', margin: '0 auto', boxShadow: shadow, borderRadius: '6px', overflow: 'hidden' }}>
          <iframe
            ref={frameRef}
            srcDoc={html}
            title="Paper Preview"
            style={{ width: '100%', minHeight: '800px', border: 'none', background: '#fff', display: 'block' }}
          />
        </div>
      </div>
    );
  }

  const scale = fullSize ? 1 : Math.min(1, boxWidth / PAPER_WIDTH);
  return (
    <div ref={boxRef} style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
        <span style={{ fontSize: '12px', color: '#475569' }}>
          {fullSize ? 'Full size: scroll sideways to see all' : 'Fits your screen. Tap Zoom in to read closely.'}
        </span>
        <button
          type="button"
          onClick={() => setFullSize(f => !f)}
          style={{
            minHeight: '36px', padding: '0 12px', borderRadius: '8px', border: '1px solid #94a3b8',
            background: '#fff', color: '#1e293b', fontSize: '12px', fontWeight: 700, cursor: 'pointer', flexShrink: 0,
          }}
        >
          {fullSize ? '🔍 Fit to screen' : '🔍 Zoom in'}
        </button>
      </div>
      <div style={{ overflowX: fullSize ? 'auto' : 'hidden', width: '100%' }}>
        <div
          style={{
            width: PAPER_WIDTH * scale, height: contentHeight * scale, margin: '0 auto',
            boxShadow: shadow, borderRadius: '4px', overflow: 'hidden', background: '#fff',
          }}
        >
          <iframe
            ref={frameRef}
            srcDoc={html}
            title="Paper Preview"
            onLoad={onLoad}
            scrolling="no"
            style={{
              width: PAPER_WIDTH, height: contentHeight, border: 'none', background: '#fff', display: 'block',
              transform: `scale(${scale})`, transformOrigin: 'top left',
            }}
          />
        </div>
      </div>
    </div>
  );
}