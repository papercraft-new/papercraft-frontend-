'use client';
// components/settings/Kit.tsx
// Small shared building blocks for account-style pages (Settings, Institute Profile):
// page header, section cards with a footer action bar, form fields, buttons and badges.

import React from 'react';

export function KitStyles() {
  return (
    <style>{`
      .pt-card{background:hsl(222 41% 12%);border:1px solid hsl(217 33% 18%);border-radius:16px;overflow:hidden}
      .pt-card-head{display:flex;gap:14px;align-items:flex-start;padding:20px 22px 0}
      .pt-card-body{padding:18px 22px 22px}
      .pt-card-foot{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:14px 22px;background:hsl(222 45% 9.5%);border-top:1px solid hsl(217 33% 18%)}
      .pt-icon{width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;background:rgba(59,130,246,.14);border:1px solid rgba(59,130,246,.25)}
      .pt-label{display:block;font-size:13px;font-weight:600;color:#cbd5e1;margin-bottom:7px}
      .pt-hint{font-size:12px;color:#64748b;margin-top:6px;line-height:1.5}
      .pt-input{width:100%;box-sizing:border-box;min-height:44px;padding:10px 13px;border-radius:10px;background:hsl(222 47% 7.5%);border:1px solid hsl(217 33% 20%);color:#f1f5f9;font-size:15px;font-family:inherit;outline:none;transition:border-color .15s, box-shadow .15s}
      .pt-input::placeholder{color:#475569}
      .pt-input:hover:not(:disabled){border-color:hsl(217 33% 28%)}
      .pt-input:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.22)}
      .pt-input:disabled,.pt-input[readonly]{opacity:.7;cursor:not-allowed}
      .pt-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:0 18px;border-radius:10px;font-size:14px;font-weight:700;font-family:inherit;cursor:pointer;border:1px solid transparent;transition:filter .15s, background .15s, border-color .15s;white-space:nowrap}
      .pt-btn:disabled{opacity:.5;cursor:not-allowed}
      .pt-btn-primary{color:#fff;background:linear-gradient(135deg,#2563eb,#0891b2)}
      .pt-btn-primary:hover:not(:disabled){filter:brightness(1.1)}
      .pt-btn-secondary{color:#e2e8f0;background:hsl(222 30% 16%);border-color:hsl(217 33% 25%)}
      .pt-btn-secondary:hover:not(:disabled){background:hsl(222 30% 20%)}
      .pt-btn-danger{color:#fff;background:#dc2626}
      .pt-btn-danger:hover:not(:disabled){filter:brightness(1.1)}
      .pt-btn-link{color:#f87171;background:transparent;padding:0 4px;min-height:36px}
      .pt-grid-2{display:grid;grid-template-columns:1fr 1fr;gap:16px}
      .pt-row{display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap}
      .pt-divider{height:1px;background:hsl(217 33% 18%);margin:18px 0}
      @media (max-width:640px){
        .pt-grid-2{grid-template-columns:1fr}
        .pt-input{font-size:16px}
        .pt-card-head{padding:16px 16px 0}.pt-card-body{padding:14px 16px 18px}.pt-card-foot{padding:12px 16px}
        .pt-card-foot .pt-btn{flex:1 1 auto}
      }
    `}</style>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <div className="pt-row" style={{ marginBottom: 24, alignItems: 'flex-end' }}>
      <div style={{ minWidth: 0 }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, color: '#f8fafc', margin: 0, letterSpacing: '-0.01em' }}>{title}</h1>
        {subtitle && <p style={{ color: '#94a3b8', fontSize: 14, margin: '6px 0 0', lineHeight: 1.5 }}>{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Card({
  icon, title, description, children, footer, tone,
}: {
  icon?: string; title: string; description?: string; children?: React.ReactNode; footer?: React.ReactNode; tone?: 'danger';
}) {
  return (
    <section className="pt-card" style={tone === 'danger' ? { borderColor: 'rgba(239,68,68,.35)' } : undefined}>
      <div className="pt-card-head">
        {icon && <div className="pt-icon" style={tone === 'danger' ? { background: 'rgba(239,68,68,.12)', borderColor: 'rgba(239,68,68,.3)' } : undefined}>{icon}</div>}
        <div style={{ minWidth: 0 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: '#f1f5f9', margin: 0 }}>{title}</h2>
          {description && <p style={{ fontSize: 13, color: '#94a3b8', margin: '4px 0 0', lineHeight: 1.5 }}>{description}</p>}
        </div>
      </div>
      {children && <div className="pt-card-body">{children}</div>}
      {footer && <div className="pt-card-foot">{footer}</div>}
    </section>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="pt-label">{label}</label>
      {children}
      {error ? <div className="pt-hint" style={{ color: '#f87171' }}>{error}</div> : hint ? <div className="pt-hint">{hint}</div> : null}
    </div>
  );
}

export function Badge({ tone, children }: { tone: 'green' | 'amber' | 'blue' | 'gray'; children: React.ReactNode }) {
  const c = {
    green: ['rgba(52,211,153,.12)', 'rgba(52,211,153,.35)', '#34d399'],
    amber: ['rgba(251,191,36,.12)', 'rgba(251,191,36,.35)', '#fbbf24'],
    blue: ['rgba(59,130,246,.14)', 'rgba(59,130,246,.35)', '#60a5fa'],
    gray: ['rgba(148,163,184,.12)', 'rgba(148,163,184,.3)', '#94a3b8'],
  }[tone];
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700, background: c[0], border: `1px solid ${c[1]}`, color: c[2], whiteSpace: 'nowrap' }}>
      {children}
    </span>
  );
}

export function Avatar({ name, url, size = 56 }: { name?: string | null; url?: string | null; size?: number }) {
  const initial = (name || '?').trim()[0]?.toUpperCase() || '?';
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />;
  }
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.42, fontWeight: 800, color: '#fff', background: 'linear-gradient(135deg,#2563eb,#06b6d4)' }}>
      {initial}
    </div>
  );
}

/** A tick/dot list that shows which password rules are met. */
export function Rules({ items }: { items: { ok: boolean; text: string }[] }) {
  return (
    <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: '4px 12px' }}>
      {items.map(i => (
        <li key={i.text} style={{ fontSize: 12, color: i.ok ? '#34d399' : '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 14, height: 14, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 900, background: i.ok ? 'rgba(52,211,153,.2)' : 'rgba(100,116,139,.2)', border: `1px solid ${i.ok ? '#34d399' : '#475569'}` }}>
            {i.ok ? '✓' : ''}
          </span>
          {i.text}
        </li>
      ))}
    </ul>
  );
}