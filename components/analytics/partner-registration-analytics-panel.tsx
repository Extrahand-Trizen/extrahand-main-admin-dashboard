'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { PartnerRegistrationCounts } from '@/types';

type StatusKey = Exclude<keyof PartnerRegistrationCounts, 'total'>;

const STATUS_CONFIG: Array<{
  key: StatusKey;
  label: string;
  color: string;
  background: string;
}> = [
  { key: 'approved', label: 'Approved', color: '#16a34a', background: 'bg-green-600' },
  { key: 'pendingReview', label: 'Pending review', color: '#3b82f6', background: 'bg-blue-500' },
  { key: 'rejected', label: 'Rejected', color: '#ef4444', background: 'bg-red-500' },
  { key: 'notCompleted', label: 'Not completed', color: '#f59e0b', background: 'bg-amber-500' },
  { key: 'suspended', label: 'Suspended', color: '#6b7280', background: 'bg-gray-500' },
];

type BreakdownRow = {
  label: string;
  counts: PartnerRegistrationCounts;
};

function getDonutBackground(counts: PartnerRegistrationCounts): string {
  if (counts.total <= 0) return 'conic-gradient(#e5e7eb 0deg 360deg)';

  let currentPercent = 0;
  const segments = STATUS_CONFIG
    .map(({ key, color }) => {
      const start = currentPercent;
      currentPercent += (counts[key] / counts.total) * 100;
      return `${color} ${start}% ${currentPercent}%`;
    });

  return `conic-gradient(${segments.join(', ')})`;
}

function StackedBreakdown({ rows }: { rows: BreakdownRow[] }) {
  if (rows.length === 0) {
    return <p className="text-sm text-gray-500">No partner registration data available.</p>;
  }

  return (
    <div className="space-y-2.5">
      {rows.map(({ label, counts }) => (
        <div
          key={label}
          className="grid grid-cols-[7.5rem_minmax(0,1fr)_3rem] items-center gap-2"
        >
          <span className="truncate text-xs text-gray-700" title={label}>{label}</span>
          <div
            className="flex h-6 min-w-0 overflow-hidden rounded-md bg-gray-100"
            role="img"
            aria-label={`${label}: ${counts.total.toLocaleString()} partner registrations`}
          >
            {STATUS_CONFIG.map(({ key, label: statusLabel, background }) => {
              const value = counts[key];
              if (value <= 0 || counts.total <= 0) return null;

              const width = (value / counts.total) * 100;
              return (
                <div
                  key={key}
                  className={`flex h-full shrink-0 items-center justify-center ${background}`}
                  style={{ width: `${width}%` }}
                  title={`${statusLabel}: ${value.toLocaleString()}`}
                >
                  {width >= 10 && (
                    <span className="truncate px-1 text-[10px] font-medium text-white">
                      {value.toLocaleString()}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <span className="text-right text-xs font-semibold text-gray-700">
            {counts.total.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

export function PartnerRegistrationAnalyticsPanel({
  overall,
  cityWise,
  categoryWise,
  isLoading,
  isError,
}: {
  overall?: PartnerRegistrationCounts;
  cityWise: BreakdownRow[];
  categoryWise: BreakdownRow[];
  isLoading: boolean;
  isError: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Partner Registration Status</CardTitle>
        <CardDescription>
          Registration outcomes by status, city, and partner category.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="h-52 animate-pulse rounded-lg bg-gray-100" aria-label="Loading partner registration analytics" />
        ) : isError || !overall ? (
          <p className="text-sm text-red-600">Unable to load partner registration analytics.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Registration status legend">
              {STATUS_CONFIG
                .filter(({ key }) => key !== 'suspended' || overall.suspended > 0)
                .map(({ key, label, color }) => (
                  <div key={key} className="flex items-center gap-1.5 text-xs text-gray-600">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />
                    {label}
                  </div>
                ))}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="flex min-h-44 items-center gap-6 rounded-lg border p-4">
                <div
                  className="relative h-32 w-32 shrink-0 rounded-full"
                  style={{ background: getDonutBackground(overall) }}
                  role="img"
                  aria-label={`Partner registration status for ${overall.total.toLocaleString()} registered partners`}
                >
                  <div className="absolute inset-5 flex flex-col items-center justify-center rounded-full bg-white">
                    <span className="text-xl font-bold text-gray-900">
                      {overall.total.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-gray-500">registered</span>
                  </div>
                </div>
                <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3">
                  {STATUS_CONFIG
                    .filter(({ key }) => key !== 'suspended' || overall.suspended > 0)
                    .map(({ key, label, color }) => {
                      const count = overall[key];
                      const percent = overall.total > 0
                        ? Math.round((count / overall.total) * 100)
                        : 0;
                      return (
                        <div key={key} className="min-w-0">
                          <p className="truncate text-xs font-medium" style={{ color }}>{label}</p>
                          <p className="text-sm font-semibold text-gray-900">
                            {count.toLocaleString()} <span className="text-xs font-normal text-gray-500">{percent}%</span>
                          </p>
                        </div>
                      );
                    })}
                </div>
              </section>

              <section className="rounded-lg border p-4">
                <h3 className="mb-3 text-sm font-medium text-gray-800">City-wise</h3>
                <StackedBreakdown
                  rows={[...cityWise]
                    .sort((a, b) => b.counts.total - a.counts.total || a.label.localeCompare(b.label))}
                />
              </section>
            </div>

            <section className="rounded-lg border p-4">
              <h3 className="mb-3 text-sm font-medium text-gray-800">Category-wise</h3>
              <StackedBreakdown rows={categoryWise} />
            </section>

            <p className="text-xs text-gray-500">
              Partners with multiple categories are counted in each category, so category totals can exceed the overall total.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
