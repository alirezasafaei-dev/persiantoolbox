interface Props {
  labels: string[];
  current: number;
}

export default function DocumentSteps({ labels, current }: Props) {
  return (
    <nav aria-label="مراحل سند" className="space-y-2">
      <p
        className="flex items-center justify-between gap-3 text-sm text-(--text-secondary) md:hidden"
        aria-current="step"
      >
        <strong className="text-(--text-primary)">{labels[current]}</strong>
        <span>
          مرحله {(current + 1).toLocaleString('fa-IR')} از {labels.length.toLocaleString('fa-IR')}
        </span>
      </p>
      <ol className="hidden flex-wrap gap-x-4 gap-y-2 text-xs md:flex">
        {labels.map((label, i) => {
          let color = 'bg-(--surface-2) text-(--text-muted)';
          if (i < current) {
            color = 'bg-success text-(--text-inverted)';
          }
          if (i === current) {
            color = 'bg-primary text-(--text-inverted)';
          }
          return (
            <li
              key={label}
              aria-current={i === current ? 'step' : undefined}
              className="inline-flex items-center gap-1.5"
            >
              <span
                aria-hidden="true"
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-bold ${color}`}
              >
                {i < current ? '✓' : (i + 1).toLocaleString('fa-IR')}
              </span>
              <span
                className={
                  i === current ? 'font-bold text-(--text-primary)' : 'text-(--text-secondary)'
                }
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>
      <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-(--surface-2)">
        <div
          className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none"
          style={{ width: `${((current + 1) / labels.length) * 100}%` }}
        />
      </div>
    </nav>
  );
}
