'use client';

import { Field, SeoTool, useTextAnalysis } from '../SeoTool';
import { analyzeHeadingStructure } from '@/lib/seo-signals';
import { ReportRows } from '../ReportRows';

export default function HeadingStructureChecker() {
  const { input, change, field, result, actions } = useTextAnalysis(analyzeHeadingStructure);
  return (
    <SeoTool
      title="بررسی ساختار H1 تا H6"
      description="تیترها به ترتیب حضور در HTML شمارش می‌شوند. کد واردشده اجرا نمی‌شود."
      submit="تحلیل ساختار"
      actions={actions}
      output={
        result ? (
          <>
            <div dir="ltr" className="flex flex-wrap gap-x-5 gap-y-2">
              {Object.entries(result.counts).map(([level, n]) => (
                <span key={level}>
                  {level}: {n}
                </span>
              ))}
            </div>
            {result.missingH1 ? <p>تیتر اصلی H1 پیدا نشد.</p> : null}
            {result.multipleH1 ? <p>چند تیتر H1 پیدا شد. عنوان اصلی صفحه را بررسی کنید.</p> : null}
            {result.emptyHeadings.length > 0 && (
              <p>تعداد تیترهای خالی: {result.emptyHeadings.length}</p>
            )}
            {result.skippedLevels.length > 0 && (
              <p>
                پرش از سطح <bdi>{result.skippedLevels.join(', ')}</bdi>
              </p>
            )}
            <ReportRows
              label="پرش‌های ساختاری"
              entries={result.orderIssues}
              render={(issue) => issue}
            />
            <ReportRows
              label="تیترها"
              entries={result.headings}
              render={({ tag, text }) => (
                <>
                  <bdi>{tag}</bdi> · <bdi>{text || 'تیتر خالی'}</bdi>
                </>
              )}
            />
          </>
        ) : null
      }
    >
      <Field
        {...field('html')}
        label="کد HTML صفحه"
        dir="ltr"
        rows={8}
        value={input}
        onEdit={change}
      />
    </SeoTool>
  );
}
