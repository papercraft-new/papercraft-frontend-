'use client';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { imagesApi, instituteApi } from '@/lib/api';
import { Badge, Card, Field, KitStyles, PageHeader } from '@/components/settings/Kit';

type Institute = { id: string; name: string; address: string | null; affiliation: string | null; logoUrl: string | null };
type Form = { name: string; address: string; affiliation: string; logoUrl: string };
const EMPTY: Form = { name: '', address: '', affiliation: '', logoUrl: '' };

export default function InstitutePage() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [canEdit, setCanEdit] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [exists, setExists] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  const [saved, setSaved] = useState<Form>(EMPTY);

  const set = (patch: Partial<Form>) => setForm(f => ({ ...f, ...patch }));
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  useEffect(() => {
    instituteApi
      .get()
      .then(res => {
        const d = res.data?.data;
        const i: Institute | null = d?.institution || null;
        setCanEdit(d?.canEdit !== false);
        if (i) {
          const f = { name: i.name || '', address: i.address || '', affiliation: i.affiliation || '', logoUrl: i.logoUrl || '' };
          setExists(true);
          setForm(f);
          setSaved(f);
        }
      })
      .catch(() => toast.error('Could not load your institute profile.'))
      .finally(() => setLoading(false));
  }, []);

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g)$/i.test(file.type)) return toast.error('Please choose a PNG or JPG logo.');
    if (file.size > 2 * 1024 * 1024) return toast.error('The logo must be under 2 MB.');
    setUploading(true);
    try {
      const res = await imagesApi.upload(file, file.name);
      const url = res.data?.image?.url;
      if (!url) throw new Error('no url');
      set({ logoUrl: url });
      toast.success('Logo uploaded. Save to keep it.');
    } catch {
      toast.error('Could not upload the logo. Please try again.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const save = async () => {
    if (form.name.trim().length < 2) return toast.error('Please enter the institute name.');
    setSaving(true);
    try {
      await instituteApi.save({
        name: form.name.trim(),
        address: form.address.trim(),
        affiliation: form.affiliation.trim(),
        logoUrl: form.logoUrl,
      });
      const clean = { ...form, name: form.name.trim(), address: form.address.trim(), affiliation: form.affiliation.trim() };
      setForm(clean);
      setSaved(clean);
      setExists(true);
      qc.invalidateQueries({ queryKey: ['institute'] });
      toast.success('Institute profile saved.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ color: '#64748b', padding: '2rem' }}>Loading...</div>;

  return (
    <div style={{ maxWidth: 1060, margin: '0 auto', padding: '1.5rem 1.25rem 3rem' }}>
      <KitStyles />
      <style>{`
        .inst-layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:20px;align-items:start}
        .inst-sticky{position:sticky;top:16px}
        @media (max-width:900px){.inst-layout{grid-template-columns:1fr}.inst-sticky{position:static}}
      `}</style>

      <PageHeader
        title="Institute profile"
        subtitle="Set this once. It is filled in and locked on every paper, so all your papers look the same."
        right={exists ? <Badge tone="green">Profile saved</Badge> : <Badge tone="amber">Not set up yet</Badge>}
      />

      {!canEdit && (
        <div style={{ marginBottom: 16, padding: '12px 16px', borderRadius: 12, background: 'rgba(251,191,36,.1)', border: '1px solid rgba(251,191,36,.3)', color: '#fcd34d', fontSize: 13 }}>
          Only the institute owner can change these details.
        </div>
      )}

      <div className="inst-layout">
        {/* Form */}
        <Card
          icon="🏫"
          title="Institute details"
          description="These appear at the top of your question papers."
          footer={
            <>
              <span style={{ fontSize: 12, color: dirty ? '#fbbf24' : '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                {dirty && <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#fbbf24' }} />}
                {dirty ? 'You have unsaved changes' : exists ? 'All changes saved' : 'Fill in the name to get started'}
              </span>
              <button className="pt-btn pt-btn-primary" disabled={!canEdit || saving || uploading || !dirty} onClick={save}>
                {saving ? 'Saving...' : exists ? 'Save changes' : 'Save profile'}
              </button>
            </>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Field label="Institute name *">
              <input className="pt-input" value={form.name} onChange={e => set({ name: e.target.value })} disabled={!canEdit} maxLength={120} placeholder="e.g. Delhi Public School, Hyderabad" />
            </Field>
            <Field label="Address" hint="Optional. Street, city and PIN code.">
              <input className="pt-input" value={form.address} onChange={e => set({ address: e.target.value })} disabled={!canEdit} maxLength={300} placeholder="Street, city, PIN" />
            </Field>
            <Field label="Board or affiliation" hint="Optional. For example CBSE or State Board. Saved with your profile, not printed on papers yet.">
              <input className="pt-input" value={form.affiliation} onChange={e => set({ affiliation: e.target.value })} disabled={!canEdit} maxLength={80} placeholder="e.g. CBSE, State Board" />
            </Field>
          </div>

          <div className="pt-divider" />

          <div className="pt-label">Logo</div>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ width: 104, height: 104, borderRadius: 14, border: '1.5px dashed hsl(217 33% 28%)', background: 'hsl(222 47% 7.5%)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
              {form.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.logoUrl} alt="Logo" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', padding: 8 }} />
              ) : (
                <span style={{ fontSize: 12, color: '#475569', textAlign: 'center', padding: 8 }}>No logo yet</span>
              )}
            </div>
            <div style={{ flex: '1 1 220px', minWidth: 0 }}>
              <div style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.5 }}>PNG or JPG, under 2 MB. A square or wide logo on a plain background works best. It is shown on the Professional template.</div>
              <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg" style={{ display: 'none' }} onChange={e => pickLogo(e.target.files?.[0])} />
                <button type="button" className="pt-btn pt-btn-secondary" disabled={!canEdit || uploading} onClick={() => fileRef.current?.click()}>
                  {uploading ? 'Uploading...' : form.logoUrl ? 'Change logo' : 'Upload logo'}
                </button>
                {form.logoUrl && canEdit && (
                  <button type="button" className="pt-btn pt-btn-link" onClick={() => set({ logoUrl: '' })}>Remove</button>
                )}
              </div>
            </div>
          </div>
        </Card>

        {/* Preview */}
        <div className="inst-sticky" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card icon="👁️" title="How it looks on a paper" description="Live preview of the Professional template header.">
            <div style={{ background: '#fff', color: '#111', borderRadius: 10, padding: '16px 14px', fontFamily: 'Arial, sans-serif', boxShadow: '0 6px 24px rgba(0,0,0,.35)' }}>
              <div style={{ display: 'flex', alignItems: 'stretch', gap: 12 }}>
                <div style={{ width: 78, minHeight: 78, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {form.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={form.logoUrl} alt="Logo" style={{ maxWidth: 78, maxHeight: 78, objectFit: 'contain' }} />
                  ) : (
                    <div style={{ width: 78, height: 78, borderRadius: '50%', border: '2px solid #1F2937', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, color: '#aaa' }}>LOGO</div>
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0, border: '2px solid #1F2937', borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{ background: '#1F2937', color: '#fff', fontWeight: 700, fontSize: 14, textTransform: 'uppercase', letterSpacing: 0.5, padding: '7px 10px', wordBreak: 'break-word' }}>
                    {form.name.trim() || 'Your Institute Name'}
                  </div>
                  {form.address.trim() && <div style={{ fontSize: 10.5, color: '#333', padding: '4px 10px' }}>📍 {form.address}</div>}
                </div>
              </div>
              <div style={{ fontSize: 11, color: '#666', background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 4, padding: '6px 10px', marginTop: 10 }}>
                Subject · Class · Date · Duration · Marks
              </div>
            </div>
          </Card>

          <div style={{ padding: '14px 16px', borderRadius: 14, background: 'rgba(59,130,246,.08)', border: '1px solid rgba(59,130,246,.25)', fontSize: 13, color: '#bfdbfe', lineHeight: 1.6 }}>
            <strong style={{ color: '#93c5fd' }}>Locked on every paper.</strong> Once saved, the exam-details form fills in your institute name and keeps it fixed, so no paper goes out with a different header.
          </div>
        </div>
      </div>
    </div>
  );
}