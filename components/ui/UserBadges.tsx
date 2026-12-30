'use client';

type Badge = {
  id: string;
  name: string;
  icon: string;
  description: string;
  threshold: number;
};

const BADGES: Badge[] = [
  { id: 'beginner', name: 'مبتدی', icon: '🌱', description: 'اولین بازدید', threshold: 1 },
  { id: 'explorer', name: 'کاشف', icon: '🔍', description: '۵ بازدید', threshold: 5 },
  { id: 'regular', name: 'مرتب', icon: '⭐', description: '۱۵ بازدید', threshold: 15 },
  { id: 'pro', name: 'حرفه‌ای', icon: '💎', description: '۳۰ بازدید', threshold: 30 },
  { id: 'expert', name: 'متخصص', icon: '🏆', description: '۵۰ بازدید', threshold: 50 },
  { id: 'master', name: 'استاد', icon: '👑', description: '۱۰۰ بازدید', threshold: 100 },
];

function getEarnedBadges(total: number): Badge[] {
  return BADGES.filter((b) => total >= b.threshold);
}

function getNextBadge(total: number): Badge | null {
  return BADGES.find((b) => total < b.threshold) ?? null;
}

export default function UserBadges({ total }: { total: number }) {
  const earned = getEarnedBadges(total);
  const next = getNextBadge(total);

  if (total === 0) {
    return null;
  }

  return (
    <section className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5">
      <h3 className="text-lg font-bold text-(--text-primary) mb-3">نشان‌های بازدید این مرورگر</h3>

      <div className="flex flex-wrap gap-2 mb-4">
        {earned.map((badge) => (
          <div
            key={badge.id}
            className="flex items-center gap-2 rounded-full border border-(--border-light) bg-(--surface-2) px-3 py-1.5"
            title={badge.description}
          >
            <span className="text-lg">{badge.icon}</span>
            <span className="text-sm font-semibold text-(--text-primary)">{badge.name}</span>
          </div>
        ))}
      </div>

      {next ? (
        <div className="text-sm text-(--text-muted)">
          <span className="font-semibold">بعدی:</span> {next.icon} {next.name} —{' '}
          {next.threshold - total} بازدید دیگر
        </div>
      ) : null}

      <div className="mt-2 text-xs text-(--text-muted)">مجموع بازدید: {total}</div>
    </section>
  );
}
