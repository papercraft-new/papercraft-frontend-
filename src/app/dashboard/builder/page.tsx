'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { usePaperStore } from '@/store/paperStore';
import { useAuthStore } from '@/store/authStore';
import { papersApi } from '@/lib/api';
import { FitPaperFrame } from '@/components/preview/FitPaperFrame';
import { ExamDetailsModal } from '@/components/builder/ExamDetailsModal';
import { ImageAttachments } from '@/components/builder/ImageAttachments';
import { TableEditor } from '@/components/builder/TableEditor';
import { EquationHelper } from '@/components/builder/EquationHelper';
import { MatchEditor } from '@/components/builder/MatchEditor';
import { AddQuestionModal } from '@/components/builder/AddQuestionModal';
import toast from 'react-hot-toast';
import { PublishTestModal } from '@/components/tests/PublishTestModal';
import { downloadHtmlAsPdf } from '@/lib/pdfExport';
import { track } from '@/lib/track';
import { buildPaperHtml, normalizeOptions, splitOptions } from '@/lib/paperRenderer';
import type { MCQOption } from '@/lib/paperRenderer';
import type { Section, Question } from '@/store/paperStore';
const isMobile = typeof navigator !== 'undefined' &&
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

// ─────────────────────────────────────────
// NARROW SCREEN (phones): compact question cards
// ─────────────────────────────────────────

function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

// ─────────────────────────────────────────
// STEP DEFINITIONS
// ─────────────────────────────────────────

type StepId = 'upload' | 'template' | 'edit' | 'details' | 'preview' | 'save';

const STEPS: { id: StepId; label: string; icon: string }[] = [
  { id: 'upload',   label: 'Upload & Extract', icon: '📤' },
  { id: 'template', label: 'Choose Template',  icon: '🎨' },
  { id: 'edit',     label: 'Edit Questions',   icon: '✏️' },
  { id: 'details',  label: 'Exam Details',     icon: '⚙️' },
  { id: 'preview',  label: 'Preview',          icon: '👁' },
  { id: 'save',     label: 'Save',             icon: '💾' },
];

// ─────────────────────────────────────────
// STEP BAR
// ─────────────────────────────────────────

function StepBar({
  current,
  completedUpTo,
  onStepClick,
}: {
  current: StepId;
  completedUpTo: number;
  onStepClick: (id: StepId, index: number) => void;
}) {
  const currentIndex = STEPS.findIndex(s => s.id === current);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 0, padding: '0 8px', height: '100%' }}>
      {STEPS.map((step, i) => {
        const isDone = i < currentIndex;
        const isActive = i === currentIndex;
        const isLocked = i > completedUpTo;
        const isLast = i === STEPS.length - 1;
        return (
          <React.Fragment key={step.id}>
            <button
              onClick={() => !isLocked && onStepClick(step.id, i)}
              disabled={isLocked}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 10px',
                borderRadius: '8px',
                background: isActive ? 'rgba(59,130,246,0.2)' : isDone ? 'rgba(34,197,94,0.08)' : 'transparent',
                border: isActive
                  ? '1px solid rgba(59,130,246,0.45)'
                  : isDone
                  ? '1px solid rgba(34,197,94,0.25)'
                  : '1px solid transparent',
                cursor: isLocked ? 'not-allowed' : 'pointer',
                opacity: isLocked ? 0.35 : 1,
                transition: 'all 0.15s',
                whiteSpace: 'nowrap',
              }}
            >
              <span
                style={{
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  fontSize: '10px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: isActive ? '#3b82f6' : isDone ? '#22c55e' : 'hsl(217 33% 22%)',
                  color: isActive || isDone ? '#fff' : '#64748b',
                  flexShrink: 0,
                }}
              >
                {isDone ? '✓' : i + 1}
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: isActive ? 700 : 500,
                  color: isActive ? '#93c5fd' : isDone ? '#86efac' : '#64748b',
                }}
              >
                {step.icon} {step.label}
              </span>
            </button>
            {!isLast && (
              <div
                style={{
                  width: '20px',
                  height: '1px',
                  flexShrink: 0,
                  background: i < currentIndex ? 'rgba(34,197,94,0.35)' : 'hsl(217 33% 22%)',
                }}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────

export default function BuilderPage() {
  const router = useRouter();
  const authUser = useAuthStore(s => s.user);
  const userPlan: string = (authUser?.subscription?.plan?.type || 'FREE').toUpperCase();
  const {
    title,
    setTitle,
    sections,
    examDetails,
    templateId,
    setTemplateId,
    addSection,
    updateSection,
    deleteSection,
    updateQuestion,
    deleteQuestion,
    getTotalMarks,
    getQuestionCount,
    isSaving,
    isDirty,
    setIsSaving,
    setLastSaved,
    paperId,
    setPaperId,
    
  } = usePaperStore();

  const [currentStep, setCurrentStep] = useState<StepId>('upload');
  const [completedUpTo, setCompletedUpTo] = useState<number>(0);
  const [showExamDetails, setShowExamDetails] = useState(false);
  const [showAddQuestion, setShowAddQuestion] = useState<{ sectionId: string } | null>(null);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [isExporting, setIsExporting] = useState(false);
  const [showPaperName, setShowPaperName] = useState(false);
  const [showPublishTest, setShowPublishTest] = useState(false);
const [tempPaperName, setTempPaperName] = useState('');

  // Funnel tracking: the teacher reached the editor with questions loaded (once per visit)
  const openedTracked = React.useRef(false);
  useEffect(() => {
    if (!openedTracked.current && sections.length > 0) {
      openedTracked.current = true;
      track('builder_opened', { meta: { questions: sections.reduce((n, sec) => n + sec.questions.length, 0) } });
    }
  }, [sections]);

  useEffect(() => {
    if (currentStep === 'upload' && sections.length > 0 && getQuestionCount() > 0) {
      advanceTo('template', 1);
      toast.success(`${getQuestionCount()} questions extracted! Now choose a template.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sections]);

  function advanceTo(stepId: StepId, index: number) {
    setCurrentStep(stepId);
    setCompletedUpTo(prev => Math.max(prev, index));
  }

  function goNext() {
    const idx = STEPS.findIndex(s => s.id === currentStep);
    if (idx >= STEPS.length - 1) return;
    const next = STEPS[idx + 1];
    advanceTo(next.id, idx + 1);
    if (next.id === 'details') setShowExamDetails(true);
  }

  function goPrev() {
    const idx = STEPS.findIndex(s => s.id === currentStep);
    if (idx > 0) setCurrentStep(STEPS[idx - 1].id);
  }

  function handleStepClick(id: StepId, _index: number) {
    setCurrentStep(id);
    if (id === 'details') setShowExamDetails(true);
  }

  function handleDetailsClose() {
    setShowExamDetails(false);
    if (currentStep === 'details') advanceTo('preview', 4);
  }

  const handleSave = async (
  customTitle?: string
): Promise<string | null> => {
  setIsSaving(true);

  try {
    const safeTitle = (customTitle || title || '').trim();
    const payload = {
      title: safeTitle.length >= 2 ? safeTitle : 'Untitled Question Paper',
      examDetails,
      sections,
      templateId,
      totalMarks: getTotalMarks(),
      questionCount: getQuestionCount(),
      status: 'DRAFT',
    };

    if (paperId) {
      await papersApi.update(paperId, payload);
      setLastSaved(new Date());
      toast.success('Paper saved!');
      return paperId;
    }

    const res = await papersApi.create(payload);
    const newId = res?.data?.data?.id;

    if (newId) {
      setPaperId(newId);
      setLastSaved(new Date());
      toast.success('Paper saved!');
      return newId;
    }

    toast.error('Save response invalid.');
    return null;
  } catch (err) {
    // The shared API client already shows its own message for 401, 403, 429 and server errors.
    // For everything else, say what the server actually said instead of a bare "Failed to save."
    const e = err as { response?: { status?: number; data?: { error?: string; message?: string; errors?: Array<{ msg?: string }> } } };
    const status = e.response?.status;
    if (!e.response) {
      toast.error('Could not reach the server. Check your internet and try again. Your paper is still open here.', { duration: 6000 });
    } else if (status === 413) {
      toast.error('This paper is too large to save. Remove some big pictures or split it into two papers.', { duration: 8000 });
    } else if (status !== 401 && status !== 403 && status !== 429 && !(status && status >= 500)) {
      const reason = e.response.data?.error || e.response.data?.errors?.[0]?.msg || e.response.data?.message;
      toast.error(reason ? `Could not save: ${reason}` : 'Failed to save.', { duration: 8000 });
    }
    return null;
  } finally {
    setIsSaving(false);
  }
};const handleFinalSave = async () => {
  if (!title.trim()) {
    setTempPaperName('');
    setShowPaperName(true);
    return;
  }

  const id = await handleSave(title);

  if (id) {
    advanceTo('save', 5);
  }
};

  // Shared renderer: the same HTML feeds the preview, the desktop print flow and the mobile PDF.
  const buildHtml = (tmplId: string, autoPrint = false) =>
    buildPaperHtml(
      { title, totalMarks: getTotalMarks(), examDetails, sections },
      tmplId,
      { autoPrint }
    );

 const handleExportPdf = async () => {
  setIsExporting(true);
  try {
    const fullHtml = buildHtml(templateId, true);

    // Detect mobile
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

    if (isMobile) {
      // Mobile: generate a real PDF client-side and download it
      await downloadHtmlAsPdf(fullHtml, `${(title || 'question_paper').replace(/[^a-z0-9]/gi, '_').toLowerCase()}.pdf`);
      toast.success('PDF downloaded!');
      track('export_pdf', { paperId });
    } else {
      // Desktop: open in new window and print
      const w = window.open('', '_blank');
      if (!w) {
        toast.error('Popup blocked. Please allow popups and try again.');
        return;
      }
      w.document.write(fullHtml);
      w.document.close();
      w.focus();
      setTimeout(() => {
        w.print();
        w.close();
        toast.success('Print dialog opened!');
        track('export_pdf', { paperId });
      }, 600);
    }
  } catch {
    toast.error('PDF export failed. Please try again.');
  } finally {
    setIsExporting(false);
  }
};


  const handleExportDocx = async () => {
    setIsExporting(true);
    try {
      const id = paperId || (await handleSave());
      if (!id) {
        toast.error('Save first.');
        return;
      }
      const res = await papersApi.exportDocx(id, templateId);
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(title || 'paper').replace(/[^a-z0-9]/gi, '_').toLowerCase()}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('DOCX downloaded!');
    } catch {
      toast.error('DOCX export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const cardBg = 'hsl(222 41% 12%)';
  const border = '1px solid hsl(217 33% 18%)';
  const headerBg = 'hsl(222 30% 14%)';

  const btn = (
    variant: 'default' | 'primary' | 'success' | 'warning' | 'ghost' = 'default'
  ): React.CSSProperties => ({
    padding: '7px 14px',
    borderRadius: '8px',
    fontSize: '13px',
    fontWeight: 600,
    border:
      variant === 'default'
        ? '1px solid #475569'
        : variant === 'ghost'
        ? '1px solid hsl(217 33% 22%)'
        : 'none',
    background:
      variant === 'primary'
        ? 'linear-gradient(135deg,#2563eb,#0284c7)'
        : variant === 'success'
        ? '#16a34a'
        : variant === 'warning'
        ? '#ea580c'
        : variant === 'ghost'
        ? 'transparent'
        : '#334155',
    color: variant === 'ghost' ? '#64748b' : '#fff',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '5px',
    minHeight: '34px',
    transition: 'all 0.15s',
  });

  const toggleSection = (id: string) =>
    setExpandedSections(prev => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, overflow: 'hidden', background: 'hsl(222 47% 7%)' }}>
      <div
        className="builder-topbar"
        style={{
          height: '56px',
          background: cardBg,
          borderBottom: border,
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '0 14px',
          flexShrink: 0,
        }}
      >
        <input
          value={title}
          onChange={e => setTitle(e.target.value)}
          style={{
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: '#f1f5f9',
            fontSize: '14px',
            fontWeight: 600,
            width: '180px',
            flexShrink: 0,
          }}
          placeholder="Paper title..."
          className="builder-title"
        />
        <div className="builder-divider" style={{ width: '1px', height: '24px', background: 'hsl(217 33% 22%)', flexShrink: 0 }} />
        <div className="builder-stepbar" style={{ flex: 1, overflow: 'hidden' }}>
          <StepBar current={currentStep} completedUpTo={completedUpTo} onStepClick={handleStepClick} />
        </div>
        <div className="builder-actions" style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}>
          <span style={{ fontSize: '11px', color: isDirty ? '#f59e0b' : '#64748b' }}>
            {isSaving ? '⏳ Saving…' : isDirty ? '● Unsaved' : '✓ Saved'}
          </span>
          <span
            style={{
              fontSize: '11px',
              color: '#64748b',
              background: headerBg,
              padding: '2px 8px',
              borderRadius: '5px',
              border,
              whiteSpace: 'nowrap',
            }}
          >
            {getTotalMarks()}M · {getQuestionCount()}Q
          </span>
        </div>
      </div>

      <style>{`
        .builder-stepline{display:none}
        @media (max-width:767px){
          .builder-stepline{display:block}
          .builder-stepbar,.builder-divider{display:none !important}
          .builder-topbar input.builder-title{width:auto !important;flex:1 1 0 !important;min-width:0 !important;font-size:14px !important}
          .mcq-options-grid{grid-template-columns:1fr !important}
          .sec-header .sec-actions-row{flex-wrap:wrap !important;justify-content:flex-start !important}
          .builder-preview-area{padding:8px !important}
          .builder-edit-scroll{overflow-x:hidden !important}
          .q-attach-row{display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start;margin-top:6px}
          .q-attach-row > div{margin-top:0 !important}
          .q-editor textarea,.q-editor input[type=text],.q-editor input[type=number],.q-editor select{font-size:16px !important}
          .q-meta-row select,.q-meta-row input,.q-meta-row button{min-height:40px}
          .q-meta-row input[type=number]{width:56px !important}
          .q-attach-row button{min-height:40px}
        }
      `}</style>
      <div className="builder-stepline" style={{ background: headerBg, borderBottom: border, padding: '8px 14px', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: '12px' }}>
          <span style={{ color: '#f1f5f9', fontWeight: 700 }}>
            {STEPS[Math.max(0, STEPS.findIndex(st => st.id === currentStep))].icon} {STEPS[Math.max(0, STEPS.findIndex(st => st.id === currentStep))].label}
          </span>
          <span style={{ color: '#64748b' }}>
            Step {Math.max(0, STEPS.findIndex(st => st.id === currentStep)) + 1} of {STEPS.length}
          </span>
        </div>
        <div style={{ height: '4px', background: 'hsl(217 33% 22%)', borderRadius: '2px', marginTop: '6px' }}>
          <div style={{ height: '100%', width: `${((Math.max(0, STEPS.findIndex(st => st.id === currentStep)) + 1) / STEPS.length) * 100}%`, background: 'linear-gradient(90deg,#2563eb,#06b6d4)', borderRadius: '2px', transition: 'width 0.2s' }} />
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {currentStep === 'upload' && (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 20px' }}>
            <div style={{ maxWidth: '460px', width: '100%', textAlign: 'center' }}>
              <div style={{ fontSize: '48px', marginBottom: '16px' }}>📤</div>
              <h2 style={{ color: '#f1f5f9', fontSize: '20px', fontWeight: 700, marginBottom: '8px' }}>
                Upload &amp; Extract Questions
              </h2>
              <p style={{ color: '#64748b', fontSize: '14px', marginBottom: '28px', lineHeight: '1.7' }}>
                Go to the <strong style={{ color: '#93c5fd' }}>Upload page</strong> to upload images or PDFs.
                <br />
                Once OCR is complete you will be automatically brought here.
              </p>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button style={btn('primary')} onClick={() => router.push('/dashboard/upload')}>
                  📤 Go to Upload
                </button>
                <button
                  style={btn('default')}
                  onClick={() => {
                    addSection('Section A');
                    advanceTo('template', 1);
                  }}
                >
                  ✏️ Start Manually
                </button>
              </div>
              {sections.length > 0 && (
                <div
                  style={{
                    marginTop: '20px',
                    padding: '14px 16px',
                    background: 'rgba(34,197,94,0.08)',
                    border: '1px solid rgba(34,197,94,0.25)',
                    borderRadius: '10px',
                  }}
                >
                  <p style={{ color: '#86efac', fontSize: '13px', marginBottom: '10px' }}>
                    ✓ {getQuestionCount()} questions already extracted
                  </p>
                  <button style={btn('success')} onClick={() => advanceTo('template', 1)}>
                    Continue to Edit →
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {currentStep === 'template' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ flex: 1, overflowY: 'auto', padding: '24px 16px' }}>
            {/* Header */}
            <div style={{ textAlign: 'center', marginBottom: '28px' }}>
              <div style={{ fontSize: '2rem', marginBottom: '8px' }}>🎨</div>
              <h2 style={{ color: '#f1f5f9', fontSize: '18px', fontWeight: 700, marginBottom: '6px' }}>
                Choose a Template
              </h2>
              <p style={{ color: '#64748b', fontSize: '13px' }}>
                Select how your question paper will look when exported as PDF or DOCX.
              </p>
            </div>

            {/* Template Cards */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '16px',
              maxWidth: '680px',
              margin: '0 auto 28px',
            }}>
              {[
                {
                  id: 'tpl_classic',
                  name: 'Classic',
                  badge: '⭐ Default',
                  badgeColor: '#6366f1',
                  desc: 'Clean layout with minimal top header — name, class, date, marks. MCQ options in a single row.',
                  mcq: 'All 4 options in one line',
                  planRequired: null,
                  allowedPlans: ['FREE', 'PRO', 'INSTITUTION'],
                },
                {
                  id: 'tpl_school',
                  name: 'Basic',
                  badge: 'Classic',
                  badgeColor: '#10b981',
                  desc: 'Traditional double-border layout with full institution header, subject, class, and signature block.',
                  mcq: '2×2 grid options',
                  planRequired: null,
                  allowedPlans: ['FREE', 'PRO', 'INSTITUTION'],
                },
                {
                  id: 'tpl_worksheet',
                  name: 'Worksheet',
                  badge: 'PRO',
                  badgeColor: '#f59e0b',
                  desc: 'Student worksheet — title above, Name field, single border, ~20 questions per page.',
                  mcq: '2×2 grid options',
                  planRequired: 'PRO',
                  allowedPlans: ['PRO', 'INSTITUTION'],
                },
                {
                  id: 'tpl_professional',
                  name: 'Professional',
                  badge: 'INSTITUTION',
                  badgeColor: '#8b5cf6',
                  desc: 'Formal layout with logo circle, institution info box, centred title, single page border.',
                  mcq: '2×2 grid options',
                  planRequired: 'INSTITUTION',
                  allowedPlans: ['INSTITUTION'],
                },
              ].map(tmpl => {
                const isSelected = templateId === tmpl.id;
                const isLockedTmpl = !tmpl.allowedPlans.includes(userPlan);
                return (
                  <div
                    key={tmpl.id}
                    onClick={() => {
                      if (isLockedTmpl) {
                        toast(`🔒 Upgrade to ${tmpl.planRequired} for the ${tmpl.name} template`, { icon: '⚠️' });
                        return;
                      }
                      setTemplateId(tmpl.id);
                    }}
                    style={{
                      background: isSelected ? 'rgba(59,130,246,0.08)' : 'hsl(222 41% 12%)',
                      border: `2px solid ${isSelected ? '#3b82f6' : 'hsl(217 33% 22%)'}`,
                      borderRadius: '14px',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      position: 'relative',
                    }}
                  >
                    {/* PRO/INSTITUTION badge top-right */}
                    {tmpl.planRequired && (
                      <div style={{
                        position: 'absolute', top: '8px', right: '8px', zIndex: 2,
                        background: 'rgba(0,0,0,0.7)', color: '#fbbf24',
                        fontSize: '10px', fontWeight: 700,
                        padding: '2px 7px', borderRadius: '10px',
                      }}>
                        {isLockedTmpl ? '🔒 ' : ''}{tmpl.planRequired}
                      </div>
                    )}
                    {/* Mini paper preview */}
                    <div style={{
                      background: '#fff',
                      margin: '12px 12px 0',
                      borderRadius: '6px',
                      padding: '10px',
                      height: '90px',
                      overflow: 'hidden',
                      position: 'relative',
                      border: tmpl.id === 'tpl_school' ? '2px double #1a2e5a'
                        : (tmpl.id === 'tpl_worksheet' || tmpl.id === 'tpl_professional') ? '1.5px solid #1F2937'
                        : '1px solid #e5e7eb',
                    }}>
                      {/* Classic preview */}
                      {tmpl.id === 'tpl_classic' && (
                        <>
                          <div style={{ textAlign: 'center', fontSize: '7px', fontWeight: 800, color: '#111', textTransform: 'uppercase', marginBottom: '3px' }}>Institution Name</div>
                          <div style={{ borderTop: '1px solid #888', marginBottom: '3px' }} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '5px', color: '#444', marginBottom: '3px' }}>
                            <span>Name: _______</span><span>Class: X</span><span>Date: —</span><span>Marks: 30</span>
                          </div>
                          <div style={{ borderTop: '1px solid #888', marginBottom: '4px' }} />
                          <div style={{ fontSize: '5px', color: '#555', marginBottom: '3px' }}>1. Sample question text here</div>
                          <div style={{ display: 'flex', gap: '6px', fontSize: '4.5px', color: '#666', marginLeft: '8px' }}>
                            <span><b>(a)</b> Opt A</span><span><b>(b)</b> Opt B</span><span><b>(c)</b> Opt C</span><span><b>(d)</b> Opt D</span>
                          </div>
                        </>
                      )}
                      {/* Basic preview */}
                      {tmpl.id === 'tpl_school' && (
                        <>
                          <div style={{ textAlign: 'center', fontSize: '7px', fontWeight: 800, color: '#1a2e5a', textTransform: 'uppercase', marginBottom: '2px' }}>Institution Name</div>
                          <div style={{ borderTop: '2px solid #1a2e5a', marginBottom: '2px' }} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '5px', color: '#444', marginBottom: '2px' }}>
                            <span>Subject: Math</span><span>Date: —</span>
                          </div>
                          <div style={{ borderTop: '1px solid #1a2e5a', marginBottom: '3px' }} />
                          <div style={{ fontSize: '5px', color: '#555', marginBottom: '3px' }}>1. Sample question text here</div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px', marginLeft: '8px', fontSize: '4.5px', color: '#666' }}>
                            <span><b>(a)</b> Option A</span><span><b>(b)</b> Option B</span>
                            <span><b>(c)</b> Option C</span><span><b>(d)</b> Option D</span>
                          </div>
                        </>
                      )}
                      {/* Worksheet preview */}
                      {tmpl.id === 'tpl_worksheet' && (
                        <>
                          <div style={{ textAlign: 'center', fontSize: '7px', fontWeight: 800, color: '#1F2937', textTransform: 'uppercase', marginBottom: '3px' }}>WORKSHEET NAME</div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '5px', color: '#333', borderBottom: '1px solid #1F2937', paddingBottom: '3px', marginBottom: '3px' }}>
                            <span><b>Name:</b> ______________</span><span><b>Class:</b> X</span>
                          </div>
                          {[1,2,3,4].map(n => (
                            <div key={n} style={{ fontSize: '4.5px', color: '#222', borderBottom: '0.5px solid #ddd', paddingBottom: '1px', marginBottom: '1px' }}>
                              <b>{n}.</b> Question text here ___
                            </div>
                          ))}
                        </>
                      )}
                      {/* Professional preview */}
                      {tmpl.id === 'tpl_professional' && (
                        <>
                          <div style={{ display: 'flex', gap: '4px', marginBottom: '4px' }}>
                            <div style={{ width: '22px', height: '22px', borderRadius: '50%', border: '1px solid #bbb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '3.5px', color: '#aaa', flexShrink: 0 }}>LOGO</div>
                            <div style={{ flex: 1, border: '1px solid #1F2937', padding: '2px', fontSize: '4.5px', color: '#333' }}>
                              <div style={{ fontWeight: 800, fontSize: '5px', color: '#1F2937' }}>SSS COLLEGE</div>
                              <div style={{ fontSize: '4px' }}>Gajapthimagaram</div>
                              <div style={{ fontSize: '4px' }}>Ph: 1234567890</div>
                            </div>
                          </div>
                          <div style={{ textAlign: 'center', fontSize: '6px', fontWeight: 700, color: '#1F2937', textDecoration: 'underline', marginBottom: '3px' }}>QUESTION PAPER</div>
                          <div style={{ fontSize: '4.5px', color: '#555' }}>1. Sample question text here</div>
                        </>
                      )}
                    </div>

                    {/* Info */}
                    <div style={{ padding: '10px 12px 14px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                        <span style={{ fontSize: '14px', fontWeight: 700, color: '#f1f5f9' }}>{tmpl.name}</span>
                        <span style={{
                          fontSize: '10px', fontWeight: 600, padding: '2px 7px', borderRadius: '10px',
                          background: `${tmpl.badgeColor}20`, color: tmpl.badgeColor,
                        }}>{tmpl.badge}</span>
                        {isSelected && (
                          <span style={{ marginLeft: 'auto', fontSize: '11px', color: '#3b82f6', fontWeight: 700 }}>✓ Selected</span>
                        )}
                      </div>
                      <p style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.5, marginBottom: '6px' }}>{tmpl.desc}</p>
                      <div style={{ fontSize: '10px', color: '#94a3b8', background: 'hsl(222 47% 7%)', padding: '4px 8px', borderRadius: '5px' }}>
                        📋 MCQ: {tmpl.mcq}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

          </div>

            {/* Bottom action bar: always visible, no scrolling needed to continue */}
            <div style={{ padding: '10px 14px calc(10px + env(safe-area-inset-bottom, 0px))', borderTop: border, display: 'flex', justifyContent: 'space-between', gap: '10px', background: headerBg, flexShrink: 0 }}>
              <button style={{ ...btn('ghost'), minHeight: '44px' }} onClick={goPrev}>← Back</button>
              <button
                style={{ ...btn('primary'), minHeight: '44px', flex: 1, maxWidth: '320px' }}
                onClick={() => { track('template_continued', { meta: { template: templateId } }); advanceTo('edit', 2); }}
              >
                Continue with {templateId === 'tpl_classic' ? 'Classic' : templateId === 'tpl_worksheet' ? 'Worksheet' : templateId === 'tpl_professional' ? 'Professional' : 'Basic'} →
              </button>
            </div>
          </div>
        )}

        {currentStep === 'edit' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div
              style={{
                background: headerBg,
                borderBottom: border,
                padding: '8px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#64748b',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                }}
              >
                ✏️ Edit Questions
              </span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button style={btn('default')} onClick={() => addSection('New Section')}>
                  + Add Section
                </button>
                <button style={btn('primary')} onClick={goNext}>
                  Next: Exam Details →
                </button>
              </div>
            </div>
            <div className="builder-edit-scroll" style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
              {sections.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                  <div style={{ fontSize: '2rem', marginBottom: '12px' }}>📝</div>
                  <p style={{ marginBottom: '16px' }}>No sections yet.</p>
                  <button style={btn('default')} onClick={() => addSection('Section A')}>
                    + Add First Section
                  </button>
                </div>
              ) : (
                sections.map((section, sectionIdx) => (
                  <SectionEditor
                    key={section.id}
                    firstSection={sectionIdx === 0}
                    section={section}
                    isExpanded={!expandedSections.has(section.id)}
                    onToggle={() => toggleSection(section.id)}
                    onUpdate={u => updateSection(section.id, u)}
                    onDelete={() => deleteSection(section.id)}
                    onAddQuestion={() => setShowAddQuestion({ sectionId: section.id })}
                    onUpdateQuestion={(qId, u) => updateQuestion(section.id, qId, u)}
                    onDeleteQuestion={qId => deleteQuestion(section.id, qId)}
                  />
                ))
              )}
            </div>
            <div
              style={{
                padding: '10px 14px',
                borderTop: border,
                display: 'flex',
                justifyContent: 'space-between',
                background: headerBg,
                flexShrink: 0,
              }}
            >
              <button style={btn('ghost')} onClick={goPrev}>
                ← Back
              </button>
              <button style={btn('primary')} onClick={goNext}>
                Next: Exam Details →
              </button>
            </div>
          </div>
        )}

        {currentStep === 'details' && (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 20px' }}>
            <div style={{ maxWidth: '420px', width: '100%', textAlign: 'center' }}>
              <div style={{ fontSize: '48px', marginBottom: '16px' }}>⚙️</div>
              <h2 style={{ color: '#f1f5f9', fontSize: '20px', fontWeight: 700, marginBottom: '8px' }}>
                Exam Details
              </h2>
              <p style={{ color: '#64748b', fontSize: '14px', marginBottom: '24px' }}>
                Fill in institution, subject, date, duration and instructions.
              </p>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button style={btn('ghost')} onClick={goPrev}>
                  ← Back
                </button>
                <button style={btn('warning')} onClick={() => setShowExamDetails(true)}>
                  ⚙️ Open Details Form
                </button>
                <button style={btn('primary')} onClick={() => advanceTo('preview', 4)}>
                  Skip to Preview →
                </button>
              </div>
            </div>
          </div>
        )}

        {currentStep === 'preview' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div
              style={{
                background: headerBg,
                borderBottom: border,
                padding: '8px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#64748b',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                }}
              >
                👁 Preview
              </span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button style={btn('default')} onClick={() => setShowExamDetails(true)}>
                  ⚙️ Edit Details
                </button>
                
  
                <button style={btn('success')} onClick={handleFinalSave} disabled={isSaving}>
                  {isSaving ? '⏳ Saving…' : '💾 Save Paper'}
                </button>
              </div>
            </div>
            <div className="builder-preview-area" style={{ flex: 1, overflowY: 'auto', background: '#d1d5db', padding: '16px' }}>
              <FitPaperFrame html={buildHtml(templateId)} />
            </div>
            <div
              style={{
                padding: '10px 14px',
                borderTop: border,
                display: 'flex',
                justifyContent: 'space-between',
                background: headerBg,
                flexShrink: 0,
              }}
            >
              <button style={btn('ghost')} onClick={goPrev}>
                ← Back
              </button>
              <button style={btn('success')} onClick={handleFinalSave} disabled={isSaving}>
                {isSaving ? '⏳ Saving…' : '💾 Save & Finish →'}
              </button>
            </div>
          </div>
        )}

        {currentStep === 'save' && (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 20px' }}>
            <div style={{ maxWidth: '440px', width: '100%', textAlign: 'center' }}>
              <div style={{ fontSize: '56px', marginBottom: '16px' }}>🎉</div>
              <h2 style={{ color: '#f1f5f9', fontSize: '22px', fontWeight: 700, marginBottom: '8px' }}>
                Paper Saved!
              </h2>
              <p style={{ color: '#64748b', fontSize: '14px', marginBottom: '22px', lineHeight: '1.6' }}>
                Your question paper is ready. Download it now.
              </p>

              {/* 1. The goal: get the file */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
                <button
                  style={{ ...btn('primary'), width: '100%', minHeight: '50px', fontSize: '15px', fontWeight: 800 }}
                  onClick={handleExportPdf}
                  disabled={isExporting}
                >
                  {isExporting ? '⏳ Preparing…' : isMobile ? '⬇️ Download PDF' : '🖨️ Export PDF'}
                </button>
                <button
                  style={{ ...btn('default'), width: '100%', minHeight: '46px', fontSize: '14px' }}
                  onClick={handleExportDocx}
                  disabled={isExporting}
                >
                  📄 Download Word (DOCX)
                </button>
              </div>

              {/* 2. Next step: online test */}
              {paperId && (
                <div style={{ marginBottom: '18px' }}>
                  <button
                    onClick={() => setShowPublishTest(true)}
                    style={{
                      position: 'relative',
                      width: '100%',
                      padding: '14px 18px',
                      borderRadius: '12px',
                      border: '1px solid rgba(251,191,36,0.6)',
                      background: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)',
                      color: '#fff',
                      fontSize: '15px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      boxShadow: '0 0 0 4px rgba(245,158,11,0.15), 0 8px 24px rgba(234,88,12,0.35)',
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        top: '-9px',
                        right: '12px',
                        background: '#22c55e',
                        color: '#fff',
                        fontSize: '10px',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        letterSpacing: '0.05em',
                      }}
                    >
                      NEW
                    </span>
                    🖥️ Convert to Online Test
                    <div style={{ fontSize: '11px', fontWeight: 500, opacity: 0.9, marginTop: '3px' }}>
                      Share a link — students answer on their phone or computer, results are auto-graded
                    </div>
                  </button>
                </div>
              )}

              {/* 3. Everything else */}
              <div style={{ display: 'flex', gap: '10px' }}>
                <button style={{ ...btn('ghost'), flex: 1, minHeight: '44px' }} onClick={() => setCurrentStep('preview')}>
                  👁 Back to Preview
                </button>
                <button style={{ ...btn('ghost'), flex: 1, minHeight: '44px' }} onClick={() => router.push('/dashboard')}>
                  ← Dashboard
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {showExamDetails && <ExamDetailsModal onClose={handleDetailsClose} />}
      {showPublishTest && paperId && (
        <PublishTestModal
          paper={{ id: paperId, title: title || 'Untitled Paper' }}
          onClose={() => setShowPublishTest(false)}
        />
      )}
      {showPaperName && (
  <div
    style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0,0,0,0.7)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      backdropFilter: 'blur(4px)',
    }}
  >
    <div
      style={{
        width: 'min(420px, calc(100vw - 32px))',
        maxHeight: 'calc(100dvh - 32px)',
        overflowY: 'auto',
        background: 'hsl(222 41% 12%)',
        border: '1px solid hsl(217 33% 18%)',
        borderRadius: '16px',
        padding: '24px',
      }}
    >
      <div
        style={{
          fontSize: '42px',
          textAlign: 'center',
          marginBottom: '12px',
        }}
      >
        📝
      </div>

      <h2
        style={{
          color: '#f1f5f9',
          textAlign: 'center',
          fontSize: '20px',
          marginBottom: '8px',
        }}
      >
        Give Your Paper a Name
      </h2>

      <p
        style={{
          color: '#64748b',
          textAlign: 'center',
          fontSize: '13px',
          marginBottom: '18px',
        }}
      >
        This name will appear in My Papers.
      </p>

      <input
        autoFocus
        value={tempPaperName}
        onChange={e => setTempPaperName(e.target.value)}
        placeholder="Ex: Physics Mid-Term 2026"
        style={{
          width: '100%',
          background: 'hsl(222 30% 14%)',
          border: '1px solid hsl(217 33% 18%)',
          borderRadius: '10px',
          padding: '12px',
          color: '#f1f5f9',
          fontSize: '14px',
          outline: 'none',
        }}
      />

      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '10px',
          marginTop: '20px',
        }}
      >
        <button
          style={btn('ghost')}
          onClick={() => setShowPaperName(false)}
        >
          Cancel
        </button>

        <button
          style={btn('success')}
          onClick={async () => {
  const paperName = tempPaperName.trim();

  if (!paperName) {
    toast.error('Enter paper name');
    return;
  }

  setTitle(paperName);
  setShowPaperName(false);

  const id = await handleSave(paperName);

  if (id) {
    advanceTo('save', 5);
  }
}}
        >
          💾 Save Paper
        </button>
      </div>
    </div>
  </div>
)}
      {showAddQuestion && <AddQuestionModal sectionId={showAddQuestion.sectionId} onClose={() => setShowAddQuestion(null)} />}
    </div>
  );
}

// ─────────────────────────────────────────
// SECTION EDITOR
// ─────────────────────────────────────────

interface SectionEditorProps {
  firstSection?: boolean;
  section: Section;
  isExpanded: boolean;
  onToggle: () => void;
  onUpdate: (u: Partial<Section>) => void;
  onDelete: () => void;
  onAddQuestion: () => void;
  onUpdateQuestion: (qId: string, u: Partial<Question>) => void;
  onDeleteQuestion: (qId: string) => void;
}

function SectionEditor({
  section,
  isExpanded,
  onToggle,
  onUpdate,
  onDelete,
  onAddQuestion,
  onUpdateQuestion,
  onDeleteQuestion,
  firstSection,
}: SectionEditorProps) {
  const border = '1px solid hsl(217 33% 18%)';
  return (
    <div style={{ background: 'hsl(222 47% 7%)', border, borderRadius: '10px', marginBottom: '10px', overflow: 'hidden' }}>
      {/* ── SECTION HEADER ── */}
      <div className="sec-header" style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center',
        gap: '6px', padding: '8px 10px',
        background: 'hsl(222 30% 14%)',
        borderBottom: isExpanded ? border : 'none',
      }}>
        {/* Row 1: toggle + title + stats (always visible) */}
        <div className="sec-title-row" style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, minWidth: 0 }}>
          <span style={{ color: '#64748b', fontSize: '12px', cursor: 'pointer', flexShrink: 0 }} onClick={onToggle}>
            {isExpanded ? '▼' : '▶'}
          </span>
          <input
            value={section.title}
            onChange={e => onUpdate({ title: e.target.value })}
            onClick={e => e.stopPropagation()}
            style={{
              flex: 1, minWidth: 0,
              background: 'transparent', border: 'none', outline: 'none',
              color: '#f1f5f9', fontSize: '13px', fontWeight: 600,
            }}
            placeholder="Section title..."
          />
          <span style={{
            fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap',
            background: 'hsl(222 47% 7%)', padding: '2px 7px',
            borderRadius: '5px', border, flexShrink: 0,
          }}>
            {section.questions.length}Q · {section.questions.reduce((s, q) => s + q.marks, 0)}m
          </span>
        </div>

        {/* Row 2 (on mobile wraps below): marks input + buttons */}
        <div className="sec-actions-row" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {/* Marks per question */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: '5px',
            background: 'rgba(59,130,246,0.08)',
            border: '1px solid rgba(59,130,246,0.18)',
            borderRadius: '8px', padding: '4px 8px',
          }}>
            <span style={{ fontSize: '10px', color: '#64748b', whiteSpace: 'nowrap' }}>Marks/Q</span>
            <input
              type="number" min={1}
              value={section.marksPerQuestion || ''}
              onChange={e => {
                const marks = parseInt(e.target.value, 10) || 1;
                onUpdate({ marksPerQuestion: marks, questions: section.questions.map(q => ({ ...q, marks })) });
              }}
              placeholder="—"
              style={{
                width: '40px', background: 'transparent', border: 'none', outline: 'none',
                color: '#f1f5f9', fontSize: '13px', fontWeight: 700, padding: 0,
              }}
            />
          </div>
          {/* Type for all questions in this section (options, tables etc. are kept, so it can be switched back) */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: '5px',
            background: 'rgba(59,130,246,0.08)',
            border: '1px solid rgba(59,130,246,0.18)',
            borderRadius: '8px', padding: '4px 8px',
          }}>
            <span style={{ fontSize: '10px', color: '#64748b', whiteSpace: 'nowrap' }}>Type</span>
            <select
              value={
                section.questions.length > 0 && section.questions.every(q => q.type === section.questions[0].type)
                  ? section.questions[0].type
                  : ''
              }
              onClick={e => e.stopPropagation()}
              onChange={e => {
                const type = e.target.value as Question['type'];
                if (!type) return;
                onUpdate({ questions: section.questions.map(q => ({ ...q, type })) });
              }}
              style={{
                background: 'transparent', border: 'none', outline: 'none', cursor: 'pointer',
                color: '#f1f5f9', fontSize: '12px', fontWeight: 700, padding: 0, maxWidth: '120px',
              }}
            >
              <option value="" disabled style={{ color: '#000' }}>Mixed</option>
              {QUESTION_TYPES.map(t => (
                <option key={t} value={t} style={{ color: '#000' }}>{t.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
          <button
            onClick={e => { e.stopPropagation(); onAddQuestion(); }}
            style={{
              background: 'rgba(59,130,246,0.15)', border: 'none', color: '#60a5fa',
              borderRadius: '6px', padding: '5px 10px', cursor: 'pointer',
              fontSize: '12px', fontWeight: 600, whiteSpace: 'nowrap',
            }}
          >+ Add Q</button>
          <button
            onClick={e => { e.stopPropagation(); onDelete(); }}
            style={{
              background: 'rgba(239,68,68,0.1)', border: 'none', color: '#f87171',
              borderRadius: '6px', padding: '5px 8px', cursor: 'pointer', fontSize: '13px',
            }}
          >🗑</button>
        </div>
      </div>

      {/* ── QUESTIONS ── */}
      {isExpanded && (
        <div style={{ padding: '8px' }}>
          {section.questions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '16px', fontSize: '12px', color: '#64748b' }}>
              No questions yet.{' '}
              <span style={{ color: '#60a5fa', cursor: 'pointer' }} onClick={onAddQuestion}>Add one →</span>
            </div>
          ) : (
            section.questions.map((q, qIdx) => (
              <QuestionEditor
                key={q.id}
                defaultOpen={(firstSection && qIdx === 0) || !(q.text || '').trim()}
                question={q}
                onUpdate={u => onUpdateQuestion(q.id, u)}
                onDelete={() => onDeleteQuestion(q.id)}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────
// QUESTION EDITOR
// ─────────────────────────────────────────

interface QuestionEditorProps {
  defaultOpen?: boolean;
  question: Question;
  onUpdate: (u: Partial<Question>) => void;
  onDelete: () => void;
}

const QUESTION_TYPES: Array<Question['type']> = [
  'MCQ',
  'SHORT_ANSWER',
  'LONG_ANSWER',
  'FILL_IN_BLANK',
  'TRUE_FALSE',
  'MATCH_FOLLOWING',
  'NUMERICAL',
  'DIAGRAM',
];

function QuestionEditor({ question, onUpdate, onDelete, defaultOpen = true }: QuestionEditorProps) {
  const narrow = useNarrow();
  const [open, setOpen] = useState(defaultOpen);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const border = '1px solid hsl(217 33% 18%)';
  const inputStyle: React.CSSProperties = {
    background: 'hsl(222 30% 14%)',
    border,
    borderRadius: '6px',
    padding: '4px 8px',
    color: '#f1f5f9',
    fontSize: '11px',
    outline: 'none',
  };
const { cleanedQuestionText } = normalizeOptions(question.options, question.text);

const displayOptions: MCQOption[] =
  question.type === 'MCQ'
    ? question.options && question.options.length > 0
      ? question.options.slice(0, 4).map(opt => ({
          label: opt.label,
          text: opt.text,
          isCorrect: opt.isCorrect ?? false,
          ...(opt.image ? { image: opt.image } : {}), // keep an option's picture when its text is edited
        }))
      : [
          { label: 'a', text: '', isCorrect: false },
          { label: 'b', text: '', isCorrect: false },
        ]
    : [];

const displayText = cleanedQuestionText || question.text;

  // Phones: a closed question is one tappable row (number, first words, type, marks, answer status)
  if (narrow && !open) {
    const hasAnswer =
      question.type === 'MCQ' ? displayOptions.some(o => o.isCorrect)
      : question.type === 'NUMERICAL' ? !!String(question.numeric?.answer ?? '').trim()
      : null;
    const summary = (displayText || '').replace(/\$[^$]*\$/g, ' [math] ').replace(/\s+/g, ' ').trim() || 'Empty question';
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          display: 'flex', alignItems: 'center', gap: '10px', width: '100%', textAlign: 'left', cursor: 'pointer',
          minHeight: '56px', background: 'hsl(222 41% 12%)', border, borderRadius: '8px', padding: '8px 12px', marginBottom: '8px', color: '#f1f5f9',
        }}
      >
        <span style={{ fontSize: '11px', fontWeight: 700, color: '#60a5fa', background: 'rgba(59,130,246,0.1)', padding: '2px 8px', borderRadius: '5px', flexShrink: 0 }}>
          Q{question.number}
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary}</span>
          <span style={{ display: 'block', fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
            {question.type.replace(/_/g, ' ')} · {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
            {hasAnswer !== null && (
              <span style={{ color: hasAnswer ? '#34d399' : '#fbbf24', fontWeight: 600 }}> · {hasAnswer ? '✓ answer set' : '⚠ no answer'}</span>
            )}
          </span>
        </span>
        <span style={{ color: '#64748b', fontSize: '14px', flexShrink: 0 }}>▾</span>
      </button>
    );
  }

  return (
    <div className="q-editor" style={{ background: 'hsl(222 41% 12%)', border, borderRadius: '8px', padding: '10px 12px', marginBottom: '8px' }}>
      {/* ── Q META ROW: wraps on mobile ── */}
      <div className="q-meta-row" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
        {/* Left: Q number + type + difficulty */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', flex: 1, minWidth: 0 }}>
          <span style={{
            fontSize: '11px', fontWeight: 700, color: '#60a5fa',
            background: 'rgba(59,130,246,0.1)', padding: '2px 8px',
            borderRadius: '5px', flexShrink: 0,
          }}>
            Q{question.number}
          </span>
          <select
            value={question.type}
            onChange={e => onUpdate({ type: e.target.value as Question['type'] })}
            style={{ ...inputStyle, cursor: 'pointer', flex: '1 1 130px', minWidth: 0 }}
          >
            {QUESTION_TYPES.map(t => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <select
            value={question.difficulty || 'MEDIUM'}
            onChange={e => onUpdate({ difficulty: e.target.value as Question['difficulty'] })}
            style={{ ...inputStyle, cursor: 'pointer', width: '80px', flexShrink: 0 }}
          >
            {['EASY', 'MEDIUM', 'HARD'].map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        {/* Right: marks + delete */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {narrow && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close question"
              style={{ background: 'hsl(222 30% 14%)', border, color: '#94a3b8', borderRadius: '5px', padding: '4px 8px', cursor: 'pointer', fontSize: '13px' }}
            >▴</button>
          )}
          <input
            type="number"
            value={question.marks}
            onChange={e => onUpdate({ marks: parseInt(e.target.value, 10) || 1 })}
            min={1} max={20}
            style={{ ...inputStyle, width: '44px', textAlign: 'center' }}
          />
          <span style={{ fontSize: '11px', color: '#64748b' }}>marks</span>
          <button
            onClick={narrow ? () => setConfirmDelete(true) : onDelete}
            style={{
              background: 'rgba(239,68,68,0.1)', border: 'none', color: '#f87171',
              borderRadius: '5px', padding: '4px 8px', cursor: 'pointer', fontSize: '13px',
            }}
          >🗑</button>
        </div>
      </div>

      {narrow && confirmDelete && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: '8px', padding: '8px 10px', marginBottom: '8px', fontSize: '13px', color: '#fecaca' }}>
          <span style={{ flex: 1 }}>Delete Q{question.number}?</span>
          <button type="button" onClick={() => setConfirmDelete(false)} style={{ minHeight: '36px', padding: '0 12px', borderRadius: '6px', border, background: 'hsl(222 30% 14%)', color: '#cbd5e1', fontSize: '13px', cursor: 'pointer' }}>Cancel</button>
          <button type="button" onClick={onDelete} style={{ minHeight: '36px', padding: '0 12px', borderRadius: '6px', border: 'none', background: '#dc2626', color: '#fff', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}>Delete</button>
        </div>
      )}

      <textarea
        value={displayText}
        onChange={e => {
          const t = e.target.value;
          const s = splitOptions(t);
          s.options.length >= 2 ? onUpdate({ text: s.questionText, type: 'MCQ', options: s.options }) : onUpdate({ text: t });
        }}
        placeholder="Enter question text..."
        rows={2}
        style={{
          background: 'transparent',
          border: 'none',
          outline: 'none',
          color: '#f1f5f9',
          fontSize: '13px',
          width: '100%',
          resize: 'vertical',
          fontFamily: 'inherit',
          lineHeight: '1.5',
        }}
      />

      {question.type === 'MATCH_FOLLOWING' && <MatchEditor question={question} onUpdate={onUpdate} />}
      <div className="q-attach-row">
        <EquationHelper question={question} />
        <ImageAttachments question={question} options={displayOptions} onUpdate={onUpdate} />
        <TableEditor question={question} onUpdate={onUpdate} />
      </div>

      {question.type === 'MCQ' && (
        <div style={{ marginTop: '10px' }}>
          <div
            style={{
              fontSize: '10px',
              color: '#64748b',
              marginBottom: '6px',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}
          >
            Options
          </div>
          <div className="mcq-options-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {displayOptions.map((opt, i) => (
              <div
                key={`${opt.label}-${i}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'hsl(222 47% 7%)',
                  border,
                  borderRadius: '8px',
                  padding: '6px 10px',
                  minWidth: 0,
                }}
              >
                {/* Correct answer (used by online tests; never printed) */}
                <button
                  type="button"
                  role={question.multi ? 'checkbox' : 'radio'}
                  aria-checked={!!opt.isCorrect}
                  aria-label={`Option ${opt.label.toUpperCase()} is a correct answer`}
                  title={opt.isCorrect ? 'Correct answer (tap to unmark)' : 'Mark as a correct answer'}
                  onClick={() =>
                    onUpdate({
                      options: displayOptions.map((o, j) =>
                        question.multi
                          ? { ...o, isCorrect: j === i ? !opt.isCorrect : !!o.isCorrect } // several may be correct
                          : { ...o, isCorrect: j === i ? !opt.isCorrect : false }         // only one, as before
                      ),
                    })
                  }
                  style={{
                    width: '28px', height: '28px', borderRadius: question.multi ? '6px' : '50%', flexShrink: 0, padding: 0, cursor: 'pointer',
                    fontSize: '14px', lineHeight: 1, color: '#fff',
                    border: opt.isCorrect ? '1px solid #10b981' : '1px solid #475569',
                    background: opt.isCorrect ? '#10b981' : 'transparent',
                  }}
                >
                  {opt.isCorrect ? '✓' : ''}
                </button>
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#60a5fa',
                    minWidth: '26px',
                    flexShrink: 0,
                    fontFamily: 'monospace',
                  }}
                >
                  ({opt.label})
                </span>
                <input
                  type="text"
                  value={opt.text}
                  onChange={e => {
                    const o = [...displayOptions];
                    o[i] = { ...o[i], text: e.target.value };
                    onUpdate({ options: o });
                  }}
                  placeholder={`Option ${opt.label.toUpperCase()}...`}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: '#f1f5f9',
                    fontSize: '12px',
                    fontFamily: 'inherit',
                  }}
                />
              </div>
            ))}
          </div>
          <label style={{ marginTop: '8px', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#cbd5e1', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!question.multi}
              onChange={e => {
                const on = e.target.checked;
                if (on) {
                  onUpdate({ multi: true });
                } else {
                  // back to a single correct answer: keep only the first ticked option
                  const first = displayOptions.findIndex(o => o.isCorrect);
                  onUpdate({ multi: false, options: displayOptions.map((o, j) => ({ ...o, isCorrect: j === first })) });
                }
              }}
            />
            More than one correct answer
          </label>
          <div style={{ marginTop: '6px', fontSize: '10px', color: '#64748b' }}>
            {question.multi
              ? 'Tap every correct option (squares). It is used for online tests and is never printed on the paper.'
              : 'Tap the circle in front of the correct option. It is used for online tests and is never printed on the paper.'}
          </div>
          {displayOptions.length < 4 && (
  <button
    type="button"
    onClick={() => {
      const labels = ['a', 'b', 'c', 'd'];
      const nextLabel = labels[displayOptions.length];

      onUpdate({
        options: [
          ...displayOptions,
          { label: nextLabel, text: '', isCorrect: false },
        ],
      });
    }}
    style={{
      marginTop: '6px',
      fontSize: '11px',
      color: '#60a5fa',
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      padding: '2px 0',
    }}
  >
    + Add Option
  </button>
)}
        </div>
      )}

      {question.type === 'NUMERICAL' && (
        <div style={{ marginTop: '10px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
            {([
              ['answer', 'Correct answer', '12.5'],
              ['tolerance', '± Tolerance (optional)', '0.1'],
            ] as const).map(([field, label, ph]) => (
              <label key={field} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#cbd5e1' }}>
                {label}
                <input
                  type="text"
                  inputMode="decimal"
                  value={question.numeric?.[field] ?? ''}
                  placeholder={ph}
                  onChange={e => {
                    const v = e.target.value.trim();
                    if (!/^-?\d*\.?\d*$/.test(v)) return; // numbers only
                    onUpdate({ numeric: { answer: question.numeric?.answer ?? '', tolerance: question.numeric?.tolerance, [field]: v } });
                  }}
                  style={{ width: '110px', background: 'hsl(222 47% 7%)', border, borderRadius: '6px', padding: '5px 8px', color: '#f1f5f9', fontSize: '12px', outline: 'none' }}
                />
              </label>
            ))}
          </div>
          <div style={{ marginTop: '6px', fontSize: '10px', color: '#64748b' }}>
            Used for online tests and never printed. A student&apos;s number counts as right if it is within the tolerance of the correct answer.
          </div>
        </div>
      )}

      {question.type === 'TRUE_FALSE' && (
        <div style={{ marginTop: '6px', display: 'flex', gap: '16px' }}>
          {['True', 'False'].map((v, i) => (
            <div
              key={v}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'hsl(222 47% 7%)',
                border,
                borderRadius: '8px',
                padding: '5px 10px',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#60a5fa' }}>({i === 0 ? 'a' : 'b'})</span>
              <span style={{ fontSize: '12px', color: '#f1f5f9' }}>{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}