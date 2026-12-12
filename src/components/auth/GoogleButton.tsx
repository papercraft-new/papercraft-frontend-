'use client';
// components/auth/GoogleButton.tsx
// "Continue with Google" using Google's own sign-in script. Hidden until NEXT_PUBLIC_GOOGLE_CLIENT_ID is set.

import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

// trimmed, and quotes removed, in case the .env line was written as NEXT_PUBLIC_GOOGLE_CLIENT_ID="..."
const CLIENT_ID = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim().replace(/^["']|["']$/g, '');
const NOT_SET = !CLIENT_ID || CLIENT_ID.startsWith('your-google-client-id');
const DEV = process.env.NODE_ENV !== 'production';
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

declare global {
  interface Window {
    google?: any;
  }
}

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const existing = document.querySelector(`script[src="${SCRIPT_SRC}"]`) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject());
      return;
    }
    const s = document.createElement('script');
    s.src = SCRIPT_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject();
    document.head.appendChild(s);
  });
}

export function GoogleButton({ refCode }: { refCode?: string | null }) {
  const router = useRouter();
  const { login } = useAuthStore();
  const boxRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  // warm up the dashboard so the page after sign-in opens faster
  useEffect(() => {
    router.prefetch('/dashboard');
  }, [router]);

  useEffect(() => {
    if (NOT_SET) return;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !boxRef.current || !window.google?.accounts?.id) return;
        try {
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: async (resp: { credential?: string }) => {
            if (!resp.credential) return;
            setBusy(true);
            try {
              const res = await authApi.googleLogin(resp.credential, refCode || undefined);
              const { user, token } = res.data.data;
              login(user, token);
              toast.success(`Welcome, ${user.name?.split(' ')[0] || 'there'}!`);
              router.push('/dashboard');
            } catch (err: any) {
              toast.error(err?.response?.data?.error || 'Google sign-in failed. Please try again.');
              setBusy(false);
            }
          },
        });
        // size the button to the form above/below it (Google allows 200 to 400 px)
        const width = Math.max(200, Math.min(400, wrapRef.current?.clientWidth || 320));
        // Google's own white "Continue with Google" button: the standard, familiar look
        window.google.accounts.id.renderButton(boxRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          logo_alignment: 'left',
          text: 'continue_with',
          width,
        });
        setReady(true);
        } catch {
          setFailed(true);
        }
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [login, refCode, router]);

  // While developing, say why the button is missing instead of hiding silently (never shown on the live site)
  if (NOT_SET || failed) {
    if (!DEV) return null;
    return (
      <div className="mb-4 rounded-lg border border-dashed border-amber-500/50 bg-amber-500/10 p-3 text-xs text-amber-200">
        {NOT_SET
          ? 'Google sign-in is hidden: NEXT_PUBLIC_GOOGLE_CLIENT_ID is not set. Put it in the frontend .env.local (no spaces), then stop and restart npm run dev.'
          : 'Google sign-in is hidden: Google\'s script could not load. Check your internet, VPN or ad blocker, and that http://localhost:3000 is an authorised origin.'}
        <span className="block opacity-70">(You only see this note while developing.)</span>
      </div>
    );
  }
  return (
    <div ref={wrapRef}>
      {/* opens the connection to Google early, so the button appears sooner */}
      <link rel="preconnect" href="https://accounts.google.com" />
      {busy && (
        <div className="flex h-10 w-full items-center justify-center gap-2 rounded border border-border bg-card text-sm font-medium text-foreground">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          Signing you in...
        </div>
      )}
      {!busy && !ready && (
        <div className="flex h-10 w-full items-center justify-center rounded border border-border bg-card text-sm text-muted-foreground">
          Loading Google sign-in...
        </div>
      )}
      {/* always kept in the page so Google's button survives a failed attempt; just hidden while signing in */}
      <div
        ref={boxRef}
        className="w-full justify-center"
        style={{ display: busy || !ready ? 'none' : 'flex', minHeight: 40, colorScheme: 'light' }}
      />
      <div className="my-5 flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <div className="h-px flex-1 bg-border" />
        or continue with email
        <div className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}