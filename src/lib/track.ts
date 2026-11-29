// lib/track.ts
// Tells the server that a signed-in teacher reached a step (see backend routes/events.ts).
// Fire and forget: it never waits, never shows a message and never throws, so it cannot get in the
// way of the teacher's work. It deliberately avoids the shared API client, whose error handling
// shows messages and can sign the user out.

export type FunnelEvent =
  | 'upload_started'
  | 'upload_done'
  | 'builder_opened'
  | 'template_continued'
  | 'details_saved'
  | 'export_pdf';

export function track(
  event: FunnelEvent,
  opts?: { paperId?: string | null; meta?: Record<string, string | number | boolean> }
): void {
  if (typeof window === 'undefined') return;
  try {
    const stored = localStorage.getItem('papercraft-auth');
    const token = stored ? JSON.parse(stored)?.state?.token : null;
    if (!token) return;
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
    fetch(`${base}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ event, ...(opts?.paperId ? { paperId: opts.paperId } : {}), ...(opts?.meta ? { meta: opts.meta } : {}) }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // tracking must never break the app
  }
}