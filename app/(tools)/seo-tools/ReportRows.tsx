'use client';

import { useState, type ReactNode } from 'react';
import { secondary } from './SeoTool';

const pageSize = 50;
export function ReportRows<T>({
  label,
  entries,
  render,
}: {
  label: string;
  entries: T[];
  render: (item: T) => ReactNode;
}) {
  const [page, setPage] = useState(0);
  const first = page * pageSize;
  if (!entries.length) {
    return null;
  }
  return (
    <>
      {entries.length > pageSize && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={secondary}
            aria-label={`قبلی، ${label}`}
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            قبلی
          </button>
          <span role="status">
            <span className="sr-only">{label}، </span>
            صفحه {page + 1} از {Math.ceil(entries.length / pageSize)}
          </span>
          <button
            type="button"
            className={secondary}
            aria-label={`بعدی، ${label}`}
            disabled={first + pageSize >= entries.length}
            onClick={() => setPage(page + 1)}
          >
            بعدی
          </button>
        </div>
      )}
      <ul aria-label={label} className="divide-y divide-(--border-light)">
        {entries.slice(first, first + pageSize).map((item, i) => (
          <li className="min-w-0 py-2" key={first + i}>
            {render(item)}
          </li>
        ))}
      </ul>
    </>
  );
}
