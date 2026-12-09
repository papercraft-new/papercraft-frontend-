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
  const [failed, setFailed] = useState(false);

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
            try {
              const res = await authApi.googleLogin(resp.credential, refCode || undefined);
              const { user, token } = res.data.data;
              login(user, token);
              toast.success(`Welcome, ${user.name?.split(' ')[0] || 'there'}!`);
              router.push('/dashboard');
            } catch (err: any) {
              toast.error(err?.response?.data?.error || 'Google sign-in failed. Please try again.');
            }
          },
        });
        const width = Math.max(200, Math.min(400, boxRef.current.clientWidth || 320));
        window.google.accounts.id.renderButton(boxRef.current, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          width,
        });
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
    <div>
      <div ref={boxRef} className="flex min-h-[44px] w-full justify-center" />
      <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" />
        or use your email
        <div className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}