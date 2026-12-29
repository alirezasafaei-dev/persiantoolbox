'use client';

import ClientReadyForm from '@/components/ui/ClientReadyForm';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Modal from '@/shared/ui/Modal';
import { Card, Button } from '@/components/ui';
import {
  DISCLAIMER,
  validateRentalLease,
  validateConstructionContractor,
  validateClauseDetails,
  clauseDetails,
  type ContractTemplate,
  type ContractField,
} from '@/lib/contract-tools/types';
import { tehranToday } from '@/features/date-tools/days-until';
import { renderContract, resolvedClauseText } from '@/lib/contract-tools/render';
import { getTemplate, getAllTemplates } from '@/lib/contract-tools/templates';
import ContractFormFields from './ContractFormFields';
import ContractClauseSelector from './ContractClauseSelector';
import ContractPreview from './ContractPreview';
import ExportPanel, { productForContract } from './ExportPanel';
import { useSubscriptionStatus } from '@/shared/hooks/useSubscriptionStatus';
import UpgradeModal from '@/components/features/pricing/UpgradeModal';
import ExportTerms from '@/components/features/pricing/ExportTerms';
import DraftHistory from './DraftHistory';
import { saveDraft, createDraftId, type DraftRecord } from '@/lib/contract-tools/draft-storage';
import Link from 'next/link';

type Step = 'select' | 'parties' | 'details' | 'clauses' | 'preview' | 'export';

const STEP_LABELS: Record<Step, string> = {
  select: 'انتخاب نوع قرارداد',
  parties: 'اطلاعات طرفین',
  details: 'جزئیات قرارداد',
  clauses: 'بندهای قرارداد',
  preview: 'پیش‌نمایش',
  export: 'دانلود',
};

const STEP_HEADINGS: Record<Step, string> = {
  select: 'نوع قرارداد را انتخاب کنید',
  parties: 'اطلاعات طرفین قرارداد',
  details: STEP_LABELS.details,
  clauses: STEP_LABELS.clauses,
  preview: 'پیش‌نمایش قرارداد',
  export: 'دانلود قرارداد',
};

const STEP_ORDER: Step[] = ['select', 'parties', 'details', 'clauses', 'preview', 'export'];

const isParty = (field: ContractField) =>
  ['landlord', 'tenant', 'client', 'contractor'].includes(field.group);

function defaultClauses(template?: ContractTemplate) {
  return (
    template?.clauses
      .filter((clause) => clause.defaultEnabled || clause.required)
      .map((clause) => clause.id) ?? []
  );
}

type Props = {
  initialTemplateId?: string;
};

export default function ContractWizard({ initialTemplateId }: Props) {
  const [step, setStep] = useState<Step>(initialTemplateId ? 'parties' : 'select');
  const heading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);

  useLayoutEffect(() => {
    // Preserve the initial page position. Only user navigation moves to a new step.
    if (previousStep.current === step) {
      return;
    }
    previousStep.current = step;
    const title = heading.current;
    if (!title) {
      return;
    }
    title.focus({ preventScroll: true });
    title.scrollIntoView?.({ block: 'start', behavior: 'instant' });

    // A pending scroll adjustment can still land after the step changed.
    // Recheck after the first paint, only while this heading retains focus.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (document.activeElement !== title) {
          return;
        }
        const header = document.querySelector('header[role="banner"]');
        const edge = header?.getBoundingClientRect().bottom ?? 0;
        const { top, bottom } = title.getBoundingClientRect();
        if (bottom > 0 && top < edge) {
          window.scrollBy({ top: top - edge - 8, behavior: 'instant' });
        }
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [step]);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(initialTemplateId ?? '');
  const [values, setValues] = useState<Record<string, string>>(() => ({
    signingDate: tehranToday(),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selectedClauses, setSelectedClauses] = useState<string[]>(() =>
    defaultClauses(getTemplate(initialTemplateId ?? '')),
  );
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const { isPremium } = useSubscriptionStatus();
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [draftId, setDraftId] = useState(createDraftId);
  const [saveStatus, setSaveStatus] = useState<'new' | 'edited' | 'saved' | 'failed'>('new');
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState<{
    next: ContractTemplate;
    draft: DraftRecord | undefined;
  } | null>(null);

  const template = selectedTemplateId ? getTemplate(selectedTemplateId) : undefined;
  const allTemplates = getAllTemplates();
  const product = productForContract(selectedTemplateId);
  const renderedText = useMemo(
    () =>
      template ? renderContract(template.templateId, template, values, selectedClauses, true) : '',
    [template, values, selectedClauses],
  );
  const cleanText = useMemo(
    () =>
      template ? renderContract(template.templateId, template, values, selectedClauses, false) : '',
    [template, values, selectedClauses],
  );
  const detailFields = useMemo(
    () =>
      template?.optionalClauses.flatMap((clause) =>
        selectedClauses.includes(clause.id) ? clauseDetails(clause) : [],
      ) ?? [],
    [template, selectedClauses],
  );
  const validation = useMemo(() => {
    if (!template) {
      return {};
    }
    const base =
      template.templateId === 'rental-lease'
        ? validateRentalLease(values)
        : validateConstructionContractor(values);
    for (const field of template.fields) {
      const current = values[field.id];
      if (field.type === 'select' && current && !field.options?.includes(current)) {
        base[field.id] = 'یکی از گزینه‌های فهرست را انتخاب کنید.';
      }
    }
    return { ...base, ...validateClauseDetails(detailFields, values) };
  }, [template, values, detailFields]);
  useEffect(() => setDisclaimerAccepted(false), [template, values, selectedClauses]);

  useEffect(() => {
    if (saveStatus !== 'edited' && saveStatus !== 'failed') {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveStatus]);

  const handleFieldChange = useCallback((fieldId: string, value: string) => {
    setSaveStatus('edited');
    setValues((prev) => ({ ...prev, [fieldId]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[fieldId];
      if (fieldId === 'contractAmount' || fieldId === 'advancePayment') {
        delete next['paymentStructure'];
      }
      return next;
    });
  }, []);

  const handleClauseToggle = useCallback(
    (clauseId: string) => {
      setSaveStatus('edited');
      const removed = template?.optionalClauses.find(
        (clause) => clause.id === clauseId && selectedClauses.includes(clauseId),
      );
      if (removed) {
        const omitDetails = (prev: Record<string, string>) => {
          const next = { ...prev };
          for (const { id } of clauseDetails(removed)) {
            delete next[id];
          }
          return next;
        };
        setValues(omitDetails);
        setErrors(omitDetails);
      }
      setSelectedClauses((prev) =>
        prev.includes(clauseId) ? prev.filter((id) => id !== clauseId) : [...prev, clauseId],
      );
    },
    [template, selectedClauses],
  );

  const handleSave = () => {
    if (!template) {
      return;
    }
    const now = Date.now();
    const saved = saveDraft({
      id: draftId,
      templateId: template.templateId,
      templateVersion: template.version,
      createdAt: now,
      updatedAt: now,
      inputs: values,
      selectedClauses,
      name: template.title,
    });
    setSaveStatus(saved ? 'saved' : 'failed');
    if (saved) {
      setRevision((value) => value + 1);
    }
  };

  function openTemplate(next: ContractTemplate, draft?: DraftRecord, confirmed = false) {
    if (!confirmed && (saveStatus === 'edited' || saveStatus === 'failed')) {
      setPending({ next, draft });
      return;
    }
    setPending(null);
    const allowed = [...next.fields, ...next.optionalClauses.flatMap(clauseDetails)];
    const restored = Object.fromEntries(
      allowed.flatMap(({ id }) => {
        const value = draft?.inputs[id];
        return value !== undefined ? [[id, value]] : [];
      }),
    );
    setValues({ signingDate: tehranToday(), ...restored });
    setSelectedTemplateId(next.templateId);
    setDraftId(draft?.id ?? createDraftId());
    setSaveStatus('new');
    setErrors({});
    setDisclaimerAccepted(false);
    setSelectedClauses(
      draft
        ? [...next.clauses, ...next.optionalClauses]
            .filter((clause) => clause.required || draft.selectedClauses.includes(clause.id))
            .map((clause) => clause.id)
        : defaultClauses(next),
    );
    setStep('parties');
  }

  function handleLoadDraft(draft: DraftRecord) {
    const next = getTemplate(draft.templateId);
    if (next) {
      openTemplate(next, draft);
    }
  }

  const goNext = () => {
    if (!template) {
      return;
    }
    const groups: [Step, ContractField[]][] = [
      ['parties', template.fields.filter(isParty)],
      ['details', template.fields.filter((field) => !isParty(field))],
      ['clauses', detailFields],
    ];
    for (const [target, fields] of groups) {
      if (STEP_ORDER.indexOf(target) > STEP_ORDER.indexOf(step)) {
        break;
      }
      const invalid = fields.filter((field) => validation[field.id]);
      if (invalid[0]) {
        const first = invalid[0].id;
        setErrors(
          Object.fromEntries(
            invalid.map(({ id }) => [id, validation[id] ?? 'مقدار را بررسی کنید.']),
          ),
        );
        setStep(target);
        requestAnimationFrame(() => {
          const field = document.getElementById(first);
          field?.focus({ preventScroll: true });
          field?.scrollIntoView?.({ block: 'center', behavior: 'instant' });
        });
        return;
      }
    }
    setErrors({});
    const next = STEP_ORDER[STEP_ORDER.indexOf(step) + 1];
    if (next) {
      setStep(next);
    }
  };

  const goBack = useCallback(() => {
    const idx = STEP_ORDER.indexOf(step);
    if (idx > 0) {
      setStep(STEP_ORDER[idx - 1] as (typeof STEP_ORDER)[number]);
    }
  }, [step]);

  const stepIndex = STEP_ORDER.indexOf(step);
  const progress = ((stepIndex + 1) / STEP_ORDER.length) * 100;

  return (
    <ClientReadyForm className="space-y-8">
      {Object.keys(errors).length > 0 && (
        <p role="alert" className="text-sm text-danger">
          لطفاً موارد مشخص‌شده را بررسی کنید.
        </p>
      )}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl md:text-3xl font-bold text-(--text-primary)">
            {template?.title ?? 'ساخت پیش‌نویس قرارداد'}
          </h1>
        </div>
        <p className="text-sm text-(--text-muted)">
          این ابزار صرفاً پیش‌نویس قرارداد تولید می‌کند و جایگزین مشاوره حقوقی نیست.
        </p>
      </div>

      {product ? <ExportTerms product={product} draft="TXT و PDF" /> : null}
      <nav aria-label="مراحل قرارداد" className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {STEP_ORDER.map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              <span
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${(() => {
                  if (i < stepIndex) {
                    return 'bg-success text-(--text-inverted)';
                  }
                  if (i === stepIndex) {
                    return 'bg-primary text-(--text-inverted)';
                  }
                  return 'bg-(--surface-2) text-(--text-muted)';
                })()}`}
              >
                {i < stepIndex ? '✓' : i + 1}
              </span>
              <span
                className={`${i === stepIndex ? 'text-(--text-primary) font-bold' : 'text-(--text-muted)'}`}
              >
                {STEP_LABELS[s]}
              </span>
              {i < STEP_ORDER.length - 1 && <span className="text-(--text-muted)">←</span>}
            </div>
          ))}
        </div>
        <div className="h-1.5 rounded-full bg-(--surface-2)">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </nav>

      <Card className="p-6 [&_:is(input,textarea,select,button)]:scroll-my-24">
        <h2
          ref={heading}
          tabIndex={-1}
          className="mb-6 scroll-mt-24 text-lg font-bold text-(--text-primary)"
        >
          {STEP_HEADINGS[step]}
        </h2>
        {step === 'select' && (
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              {allTemplates.map((t) => (
                <button
                  key={t.templateId}
                  type="button"
                  onClick={() => {
                    if (t.templateId === selectedTemplateId) {
                      setStep('parties');
                    } else {
                      openTemplate(t);
                    }
                  }}
                  className={`text-right rounded-md border p-5 transition-all ${
                    selectedTemplateId === t.templateId
                      ? 'border-primary bg-[rgb(var(--color-primary-rgb)/0.05)]'
                      : 'border-(--border-light) bg-(--surface-1) hover:border-primary'
                  }`}
                >
                  <div className="text-base font-bold text-(--text-primary)">{t.title}</div>
                  <div className="text-xs text-(--text-muted) mt-2 leading-5">{t.description}</div>
                  <div className="text-[10px] text-(--text-muted) mt-3">
                    {t.fields.length} فیلد · {t.clauses.length + t.optionalClauses.length} بند
                  </div>
                </button>
              ))}
            </div>

            <div className="border-t border-(--border-light) pt-6">
              {allTemplates.map((item) => (
                <DraftHistory
                  key={item.templateId}
                  templateId={item.templateId}
                  onLoadDraft={handleLoadDraft}
                />
              ))}
            </div>
          </div>
        )}

        {step === 'parties' && template ? (
          <div className="space-y-6">
            <DraftHistory
              key={template.templateId + revision}
              templateId={template.templateId}
              onLoadDraft={handleLoadDraft}
              onDeleted={(id) => {
                if (id === draftId) {
                  setDraftId(createDraftId());
                  setSaveStatus('new');
                }
              }}
            />
            <ContractFormFields
              fields={template.fields.filter(isParty)}
              values={values}
              errors={errors}
              onChange={handleFieldChange}
            />
          </div>
        ) : null}

        {step === 'details' && template ? (
          <div className="space-y-6">
            <ContractFormFields
              fields={template.fields.filter((field) => !isParty(field))}
              values={values}
              errors={errors}
              onChange={handleFieldChange}
            />
          </div>
        ) : null}

        {step === 'clauses' && template ? (
          <div className="space-y-6">
            <ContractClauseSelector
              clauses={template.clauses.map((clause) => ({
                ...clause,
                text: resolvedClauseText(clause, values),
              }))}
              optionalClauses={template.optionalClauses.map((clause) => ({
                ...clause,
                text: selectedClauses.includes(clause.id)
                  ? resolvedClauseText(clause, values)
                  : clause.text,
              }))}
              selectedClauses={selectedClauses}
              onToggle={handleClauseToggle}
            />
            <ContractFormFields
              fields={detailFields}
              values={values}
              errors={errors}
              onChange={handleFieldChange}
            />
          </div>
        ) : null}

        {step === 'preview' && (
          <div className="space-y-6">
            <p className="text-sm text-(--text-muted)">
              متن قرارداد را بررسی کنید. قبل از دانلود، سلب مسئولیت را تأیید کنید.
            </p>
            <ContractPreview renderedText={renderedText} isPremium={false} />
            <div className="rounded-md border border-[rgb(var(--color-info-rgb)/0.3)] bg-[rgb(var(--color-info-rgb)/0.08)] p-4">
              <p className="text-xs text-info leading-6">
                متن و اطلاعات طرفین در مرورگر شما می‌ماند. برای خروجی حرفه‌ای فقط نوع ابزار و
                اطلاعات لازم برای بررسی دسترسی و ثبت مصرف اعتبار به سرور ارسال می‌شود.
              </p>
            </div>
          </div>
        )}

        {step === 'export' && (
          <div className="space-y-6">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={disclaimerAccepted}
                onChange={(e) => setDisclaimerAccepted(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-(--border-light) text-primary focus:ring-primary"
                aria-label="تأیید سلب مسئولیت"
              />
              <span className="text-xs text-(--text-secondary) leading-5">{DISCLAIMER}</span>
            </label>

            {Object.keys(validation).length > 0 ? (
              <div className="text-sm text-(--text-muted)">
                <p>برای دریافت خروجی، اطلاعات زیر را کامل کنید.</p>
                <ul className="list-disc ps-5">
                  {Object.values(validation).map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {disclaimerAccepted && !Object.keys(validation).length ? (
              <ExportPanel
                renderedText={renderedText}
                templateId={selectedTemplateId}
                isPremium={isPremium}
                cleanText={cleanText}
                paidReady={Object.keys(validation).length === 0}
                onUpgrade={() => setShowUpgrade(true)}
              />
            ) : null}
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between">
        <Button variant="tertiary" onClick={goBack} disabled={stepIndex === 0}>
          بازگشت
        </Button>
        {step !== 'export' && step !== 'select' && (
          <Button onClick={goNext}>{step === 'preview' ? 'تأیید و دانلود' : 'مرحله بعد'}</Button>
        )}
      </div>

      {template && step !== 'select' ? (
        <aside className="rounded-md border border-(--border-light) p-4 space-y-3 text-sm text-(--text-secondary)">
          <p>
            ذخیره اختیاری است. اطلاعات طرفین و متن پیش‌نویس تا زمان حذف در همین مرورگر می‌ماند و
            برای دیگر استفاده‌کنندگان این دستگاه قابل مشاهده است.
          </p>
          <Button
            variant="secondary"
            onClick={handleSave}
            disabled={saveStatus === 'saved' || saveStatus === 'new'}
          >
            ذخیره پیش‌نویس روی این دستگاه
          </Button>
          {saveStatus === 'saved' && (
            <p role="status">
              پیش‌نویس ذخیره شد. برای بازیابی یا حذف، به مرحله اطلاعات طرفین بروید.
            </p>
          )}
          {saveStatus === 'failed' && (
            <p role="alert" className="text-danger">
              ذخیره انجام نشد. دسترسی و فضای ذخیره‌سازی مرورگر را بررسی کنید و صفحه را نبندید.
            </p>
          )}
        </aside>
      ) : null}

      <Modal isOpen={pending !== null} onClose={() => setPending(null)} title="تغییرهای ذخیره‌نشده">
        <p>با باز کردن این پیش‌نویس، تغییرهای ذخیره‌نشده کنار گذاشته می‌شوند.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setPending(null)}>
            بازگشت به فرم
          </Button>
          <Button
            onClick={() => {
              if (pending) {
                openTemplate(pending.next, pending.draft, true);
              }
            }}
          >
            کنار گذاشتن تغییرها
          </Button>
        </div>
      </Modal>
      {showUpgrade && product ? (
        <UpgradeModal product={product} onClose={() => setShowUpgrade(false)} />
      ) : null}
      <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5 text-center space-y-2">
        <p className="text-xs text-(--text-muted) leading-5">{DISCLAIMER}</p>
        <Link href="/contract-tools" className="text-xs text-primary hover:underline">
          بازگشت به صفحه ابزارهای قرارداد
        </Link>
      </div>
    </ClientReadyForm>
  );
}
