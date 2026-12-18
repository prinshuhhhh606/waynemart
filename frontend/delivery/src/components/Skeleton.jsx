import React, { useEffect, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export function useDelayedLoading(isLoading, hasData = false, delayMs = 120) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isLoading || hasData) {
      setVisible(false);
      return;
    }
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(timer);
  }, [isLoading, hasData, delayMs]);

  return Boolean(isLoading && !hasData && visible);
}

export function SkeletonBox({ className = '' }) {
  return <div aria-hidden="true" className={`skeleton-shimmer rounded-2xl ${className}`} />;
}

export function ApiErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="themed-card rounded-[24px] p-4 border border-red-200 bg-red-50 text-red-900 flex flex-wrap items-center justify-between gap-3" role="alert">
      <div className="flex items-center gap-2 text-xs font-semibold">
        <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-4 py-1.5 rounded-full text-xs font-bold bg-red-700 text-white hover:bg-red-800 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
      )}
    </div>
  );
}

export function DeliveryDashboardSkeleton() {
  return (
    <div className="space-y-4">
      <SkeletonBox className="h-36 w-full rounded-[28px]" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonBox key={i} className="h-20 rounded-[22px]" />
        ))}
      </div>
      <SkeletonBox className="h-12 w-full rounded-full" />
      <SkeletonBox className="h-48 w-full rounded-[26px]" />
    </div>
  );
}
