'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { authApi, usersApi } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { Avatar, Badge, Card, Field, KitStyles, PageHeader, Rules } from '@/components/settings/Kit';

type Me = { name: string | null; email: string; emailVerified: boolean; hasPassword: boolean; avatarUrl?: string | null };

const PLAN_LABEL: Record<string, string> = { FREE: 'Free plan', PRO: 'Pro plan', INSTITUTION: 'Institution plan' };

export default function SettingsPage() {
  const router = useRouter();
  const { user, updateUser, setToken, logout } = useAuthStore();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  const [confirmOthers, setConfirmOthers] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    authApi
      .getMe()
      .then(res => {
        const d = res.data?.data as Me;
        setMe(d);
        setName(d?.name || '');
      })
      .catch(() => toast.error('Could not load your account.'))
      .finally(() => setLoading(false));
  }, []);

  const nameChanged = !!me && name.trim() !== (me.name || '') && name.trim().length > 0;

  const saveName = async () => {
    const n = name.trim();
    if (n.length < 2) return toast.error('Please enter your name (at least 2 letters).');
    setSavingName(true);
    try {
      await usersApi.updateProfile({ name: n });
      updateUser({ name: n });
      setMe(m => (m ? { ...m, name: n } : m));
      toast.success('Name updated.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Could not update your name.');
    } finally {
      setSavingName(false);
    }
  };

  const rules = [
    { ok: next.length >= 8, text: '8 or more characters' },
    { ok: /[A-Z]/.test(next), text: 'One uppercase letter' },
    { ok: /[0-9]/.test(next), text: 'One number' },
    { ok: next.length > 0 && next === again, text: 'Both entries match' },
  ];
  const pwReady = !!current && rules.every(r => r.ok);

  const savePassword = async () => {
    if (!pwReady) return toast.error('Please fill every box and meet all the password rules.');
    setSavingPw(true);
    try {
      const res = await usersApi.updateProfile({ currentPassword: current, newPassword: next });
      if (res.data?.token) setToken(res.data.token); // this device stays signed in
      setCurrent('');
      setNext('');
      setAgain('');
      toast.success('Password changed. Your other devices were signed out.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Could not change the password.');
    } finally {
      setSavingPw(false);
    }
  };

  const signOutOthers = async () => {
    setSigningOut(true);
    try {
      const res = await authApi.logoutAll();
      if (res.data?.data?.token) setToken(res.data.data.token);
      setConfirmOthers(false);
      toast.success('Signed out of all other devices.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Could not sign out other devices.');
    } finally {
      setSigningOut(false);
    }
  };

  if (loading) return <div style={{ color: '#64748b', padding: '2rem' }}>Loading...</div>;
  if (!me) return <div style={{ color: '#f87171', padding: '2rem' }}>Could not load your account.</div>;

  const plan = user?.subscription?.plan?.type as string | undefined;

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '1.5rem 1.25rem 3rem' }}>
      <KitStyles />
      <PageHeader title="Settings" subtitle="Manage your account, password and the devices you are signed in on." />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Summary */}
        <div className="pt-card">
          <div className="pt-card-body pt-row" style={{ padding: '20px 22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
              <Avatar name={me.name} url={me.avatarUrl} size={60} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#f8fafc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me.name || 'Your account'}</div>
                <div style={{ fontSize: 13, color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me.email}</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <Badge tone={me.emailVerified ? 'green' : 'amber'}>{me.emailVerified ? 'Email verified' : 'Email not verified'}</Badge>
                  {plan && <Badge tone="blue">{PLAN_LABEL[plan] || plan}</Badge>}
                </div>
              </div>
            </div>
            <Link href="/dashboard/billing" className="pt-btn pt-btn-secondary" style={{ textDecoration: 'none' }}>Plan and billing</Link>
          </div>
        </div>

        {/* Personal information */}
        <Card
          icon="👤"
          title="Personal information"
          description="Your name appears on your account. Your email is used to sign in and cannot be changed here."
          footer={
            <>
              <span style={{ fontSize: 12, color: '#64748b' }}>{nameChanged ? 'You have an unsaved change.' : 'No changes to save.'}</span>
              <button className="pt-btn pt-btn-primary" disabled={savingName || !nameChanged} onClick={saveName}>
                {savingName ? 'Saving...' : 'Save changes'}
              </button>
            </>
          }
        >
          <div className="pt-grid-2">
            <Field label="Full name">
              <input className="pt-input" value={name} maxLength={80} onChange={e => setName(e.target.value)} autoComplete="name" />
            </Field>
            <Field label="Email address">
              <input className="pt-input" value={me.email} readOnly />
            </Field>
          </div>
        </Card>

        {/* Password */}
        <Card
          icon="🔒"
          title="Password"
          description={me.hasPassword ? 'Choose a strong password. Changing it signs you out of your other devices.' : undefined}
          footer={
            me.hasPassword ? (
              <>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#94a3b8', cursor: 'pointer' }}>
                  <input type="checkbox" checked={showPw} onChange={e => setShowPw(e.target.checked)} style={{ width: 18, height: 18 }} />
                  Show passwords
                </label>
                <button className="pt-btn pt-btn-primary" disabled={savingPw || !pwReady} onClick={savePassword}>
                  {savingPw ? 'Saving...' : 'Change password'}
                </button>
              </>
            ) : undefined
          }
        >
          {me.hasPassword ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <Field label="Current password">
                <input className="pt-input" type={showPw ? 'text' : 'password'} value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" />
              </Field>
              <div className="pt-grid-2">
                <Field label="New password">
                  <input className="pt-input" type={showPw ? 'text' : 'password'} value={next} onChange={e => setNext(e.target.value)} autoComplete="new-password" />
                </Field>
                <Field label="Confirm new password">
                  <input className="pt-input" type={showPw ? 'text' : 'password'} value={again} onChange={e => setAgain(e.target.value)} autoComplete="new-password" />
                </Field>
              </div>
              <Rules items={rules} />
            </div>
          ) : (
            <div style={{ fontSize: 14, color: '#94a3b8', lineHeight: 1.6 }}>
              You sign in with Google, so there is no password to manage here. Your Google account keeps you secure.
            </div>
          )}
        </Card>

        {/* Devices */}
        <Card
          icon="📱"
          title="Devices and sessions"
          description="Lost a phone, or signed in on a shared computer? End every other session in one tap."
        >
          <div className="pt-row" style={{ padding: '14px 16px', borderRadius: 12, background: 'hsl(222 47% 7.5%)', border: '1px solid hsl(217 33% 18%)' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#f1f5f9' }}>This device</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>The one you are using right now</div>
            </div>
            <Badge tone="green">Active</Badge>
          </div>

          <div style={{ marginTop: 16 }}>
            {!confirmOthers ? (
              <button className="pt-btn pt-btn-secondary" onClick={() => setConfirmOthers(true)}>Sign out of all other devices</button>
            ) : (
              <div style={{ padding: 16, borderRadius: 12, background: 'rgba(239,68,68,.08)', border: '1px solid rgba(239,68,68,.3)' }}>
                <div style={{ fontSize: 14, color: '#fecaca', marginBottom: 12 }}>
                  Every other phone and computer will be signed out. This device stays signed in.
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button className="pt-btn pt-btn-secondary" disabled={signingOut} onClick={() => setConfirmOthers(false)}>Cancel</button>
                  <button className="pt-btn pt-btn-danger" disabled={signingOut} onClick={signOutOthers}>{signingOut ? 'Signing out...' : 'Yes, sign them out'}</button>
                </div>
              </div>
            )}
          </div>

          <div className="pt-divider" />
          <div className="pt-row">
            <div style={{ fontSize: 13, color: '#94a3b8' }}>Finished here? Sign out on this device.</div>
            <button className="pt-btn pt-btn-secondary" onClick={() => { logout(); router.push('/'); }}>Sign out</button>
          </div>
        </Card>
      </div>
    </div>
  );
}