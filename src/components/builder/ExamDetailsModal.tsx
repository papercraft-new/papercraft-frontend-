'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { instituteApi } from '@/lib/api';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { usePaperStore } from '@/store/paperStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { track } from '@/lib/track';

const examSchema = z.object({
  institutionName: z.string().min(2, 'Required'),
  subject: z.string().min(1, 'Required'),
  examType: z.string().min(1, 'Required'),
  class: z.string().min(1, 'Required'),
  branch: z.string().optional(),
  academicYear: z.string().min(4, 'Required'),
  date: z.string().min(1, 'Required'),
  duration: z.string().min(1, 'Required'),
  totalMarks: z.coerce.number().min(1),
  instructionsText: z.string().optional(),
});

type ExamFormData = z.infer<typeof examSchema>;

interface ExamDetailsModalProps {
  onClose: () => void;
}

const examTypes = [
  'Final Examination',
  'Mid-term',
  'Unit Test',
  'Quarterly',
  'Half-Yearly',
  'Pre-Board',
  'Mock Test',
  'Assignment',
];

const durations = [
  '1 Hour',
  '1:30 Hours',
  '2 Hours',
  '2:30 Hours',
  '3 Hours',
  '3:30 Hours',
  '4 Hours',
];

/** Height of the screen that is really visible (it shrinks when the phone keyboard opens). */
function useVisibleHeight() {
  const [box, setBox] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => setBox({ height: Math.round(vv.height), top: Math.round(vv.offsetTop) });
    on();
    vv.addEventListener('resize', on);
    vv.addEventListener('scroll', on);
    return () => {
      vv.removeEventListener('resize', on);
      vv.removeEventListener('scroll', on);
    };
  }, []);
  return box;
}

/** Tap-to-fill options under a text field. */
function Chips({ options, value, onPick }: { options: string[]; value?: string; onPick: (v: string) => void }) {
  return (
    <div className="mt-2 flex gap-2 overflow-x-auto pb-1" style={{ WebkitOverflowScrolling: 'touch' }}>
      {options.map(o => {
        const on = (value || '').trim().toLowerCase() === o.toLowerCase();
        return (
          <button
            key={o}
            type="button"
            onClick={() => onPick(o)}
            className={`h-9 shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-medium ${on ? 'border-primary bg-primary/20 text-primary' : 'border-border text-muted-foreground'}`}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-destructive">{message}</p>;
}

export function ExamDetailsModal({ onClose }: ExamDetailsModalProps) {
  const { examDetails, setExamDetails } = usePaperStore();

  // Blank answer lines: older papers have no saved value and keep their lines; we only write a value once the teacher changes it
  const [writingSpace, setWritingSpace] = useState(examDetails.answerLines !== 'none');
  const [writingSpaceTouched, setWritingSpaceTouched] = useState(false);

  // Instructions are optional: checkbox is ticked only if instructions already exist
  const [showInstructions, setShowInstructions] = useState(
    (examDetails.instructions?.length ?? 0) > 0
  );

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ExamFormData>({
    resolver: zodResolver(examSchema),
    defaultValues: {
      institutionName: examDetails.institutionName || '',
      subject: examDetails.subject || '',
      examType: examDetails.examType || '',
      class: examDetails.class || '',
      branch: examDetails.branch || '',
      academicYear: examDetails.academicYear || '',
      date: examDetails.date || '',
      duration: examDetails.duration || '',
      totalMarks: examDetails.totalMarks || 100,
      instructionsText: examDetails.instructions?.join('\n') || '',
    },
  });

  // Institute profile: when one is saved, the header (name, address, logo) comes from it and is locked
  const { data: instResp } = useQuery({ queryKey: ['institute'], queryFn: () => instituteApi.get(), staleTime: 60 * 1000 });
  const institute = instResp?.data?.data?.institution || null;
  useEffect(() => {
    if (institute?.name) setValue('institutionName', institute.name, { shouldValidate: true });
  }, [institute?.name, setValue]);

  const visibleHeight = useVisibleHeight();
  const examTypeValue = watch('examType');
  const durationValue = watch('duration');

  const onSubmit = (data: ExamFormData) => {
    const { instructionsText, ...rest } = data;

    setExamDetails({
      ...examDetails,
      ...rest,
      ...(institute
        ? {
            institutionName: institute.name,
            institutionAddress: institute.address || undefined,
            logoUrl: institute.logoUrl || undefined,
          }
        : {}),
      ...(writingSpaceTouched ? { answerLines: writingSpace ? ('two' as const) : ('none' as const) } : {}),
      instructions: showInstructions
        ? (instructionsText || '')
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
        : [],
    });

    track('details_saved');
    toast.success('Exam details saved!');
    onClose();
  };

  return (
    <div
      className="fixed inset-x-0 z-50 bg-black/70 p-2 sm:p-4"
      style={{ top: visibleHeight ? `${visibleHeight.top}px` : 0, height: visibleHeight ? `${visibleHeight.height}px` : '100%' }}
    >
      <div className="mx-auto flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-6 sm:py-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Exam Details</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Fill the main exam information.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-muted"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          id="exam-form"
          onSubmit={handleSubmit(onSubmit)}
          className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5"
          onFocusCapture={e => {
            // keep the field being typed in clear of the keyboard
            const t = e.target as HTMLElement;
            setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 250);
          }}
        >
          <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <Label htmlFor="institutionName" className="mb-2 block text-sm font-medium">
                Institution Name *
              </Label>
              <Input
                id="institutionName"
                {...register('institutionName')}
                placeholder="e.g. Delhi Public School, Hyderabad"
                className="h-11"
                readOnly={!!institute}
                style={institute ? { opacity: 0.75, cursor: 'not-allowed' } : undefined}
              />
              <FieldError message={errors.institutionName?.message} />
              <p className="mt-1 text-xs text-muted-foreground">
                {institute ? (
                  <>
                    🔒 Locked to your Institute Profile (name, address and logo are the same on every paper).{' '}
                    <Link href="/dashboard/institute" className="underline">Change it there</Link>
                  </>
                ) : (
                  <>
                    Tip: set up an{' '}
                    <Link href="/dashboard/institute" className="underline">Institute Profile</Link>{' '}
                    to add your logo and keep this header the same on every paper.
                  </>
                )}
              </p>
            </div>

            <div>
              <Label htmlFor="subject" className="mb-2 block text-sm font-medium">
                Subject *
              </Label>
              <Input
                id="subject"
                {...register('subject')}
                placeholder="e.g. Physics"
                className="h-11"
              />
              <FieldError message={errors.subject?.message} />
            </div>

            <div>
              <Label htmlFor="class" className="mb-2 block text-sm font-medium">
                Class / Grade *
              </Label>
              <Input
                id="class"
                {...register('class')}
                placeholder="e.g. Class X - A"
                className="h-11"
              />
              <FieldError message={errors.class?.message} />
            </div>

            <div>
              <Label htmlFor="examType" className="mb-2 block text-sm font-medium">
                Exam Type *
              </Label>
              <Input
                id="examType"
                {...register('examType')}
                placeholder="e.g. Mid-term, Final Examination"
                className="h-11"
              />
              <Chips options={examTypes} value={examTypeValue} onPick={v => setValue('examType', v, { shouldValidate: true })} />
              <FieldError message={errors.examType?.message} />
            </div>

            <div>
              <Label htmlFor="date" className="mb-2 block text-sm font-medium">
                Exam Date *
              </Label>
              <Input
                id="date"
                type="date"
                {...register('date')}
                className="h-11"
              />
              <FieldError message={errors.date?.message} />
            </div>

            <div>
              <Label htmlFor="duration" className="mb-2 block text-sm font-medium">
                Duration *
              </Label>
              <Input
                id="duration"
                {...register('duration')}
                placeholder="e.g. 3 Hours"
                className="h-11"
              />
              <Chips options={durations} value={durationValue} onPick={v => setValue('duration', v, { shouldValidate: true })} />
              <FieldError message={errors.duration?.message} />
            </div>

            {/* BLANK ANSWER LINES */}
            <div className="md:col-span-2">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={writingSpace}
                  onChange={(e) => {
                    setWritingSpace(e.target.checked);
                    setWritingSpaceTouched(true);
                  }}
                  className="h-5 w-5 shrink-0 accent-primary"
                />
                Leave blank lines for written answers
                <span className="text-xs font-normal text-muted-foreground">(after calculation-type questions)</span>
              </label>
            </div>

            {/* OPTIONAL INSTRUCTIONS */}
            <div className="md:col-span-2">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={showInstructions}
                  onChange={(e) => setShowInstructions(e.target.checked)}
                  className="h-5 w-5 shrink-0 accent-primary"
                />
                Add General Instructions on paper
                <span className="text-xs font-normal text-muted-foreground">(optional)</span>
              </label>

              {showInstructions && (
                <Textarea
                  id="instructionsText"
                  {...register('instructionsText')}
                  placeholder={
                    'All questions are compulsory.\nDraw neat diagrams wherever necessary.\nCalculators are not permitted.'
                  }
                  className="mt-3 min-h-[130px] resize-y text-sm"
                />
              )}
            </div>
          </div>
        </form>

        <div className="flex shrink-0 justify-end gap-3 border-t border-border bg-background px-4 py-3 sm:px-6 sm:py-4">
          <Button type="button" variant="outline" onClick={onClose} className="h-11 px-5">
            Cancel
          </Button>
          <Button
            type="submit"
            form="exam-form"
            className="h-11 flex-1 px-5 btn-gradient sm:flex-none"
            disabled={isSubmitting}
          >
            Save Details
          </Button>
        </div>
      </div>
    </div>
  );
}