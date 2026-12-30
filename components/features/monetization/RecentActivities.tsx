'use client';

import Link from 'next/link';
import { formatDate } from './account-utils';

interface RecentActivityItem {
  path: string;
  name: string;
  timestamp: number;
}

interface RecentActivitiesProps {
  recentActivities: RecentActivityItem[];
}

export default function RecentActivities({ recentActivities }: RecentActivitiesProps) {
  if (recentActivities.length === 0) {
    return null;
  }

  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-(--text-primary)">آخرین بازدیدهای ثبت‌شده</h3>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-5">
        {recentActivities.map((activity, index) => (
          <Link
            key={`${activity.path}-${index}`}
            href={activity.path}
            prefetch={false}
            className="min-w-0 rounded-lg border border-(--border-light) bg-(--surface-1) px-4 py-3 hover:bg-(--surface-2) hover:border-primary/30 transition-all duration-(--motion-normal)"
          >
            <div className="text-sm font-semibold text-(--text-primary) wrap-anywhere">
              {activity.name}
            </div>
            <time
              className="block text-xs text-(--text-muted) mt-1"
              dateTime={new Date(activity.timestamp).toISOString()}
            >
              {formatDate(activity.timestamp)}
            </time>
          </Link>
        ))}
      </div>
    </section>
  );
}
