import React, { useEffect, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

/**
 * Delays showing shimmer skeleton briefly to prevent jarring flashes on instant/cached API responses.
 */
export function useDelayedLoading(isLoading, hasData = false, delayMs = 120) {
  const [visible, setVisible] = useState(delayMs <= 0 ? Boolean(isLoading && !hasData) : false);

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
  return <div aria-hidden="true" className={`skeleton-shimmer skeleton-adaptive rounded-2xl ${className}`} />;
}

export function ApiErrorBanner({ message, onRetry, compact = false }) {
  if (!message) return null;
  return (
    <div
      className={`themed-card ${compact ? 'rounded-2xl p-3' : 'rounded-[26px] p-5 sm:p-6'} border border-red-200 bg-red-50/90 text-red-900 flex flex-wrap items-center justify-between gap-3`}
      role="alert"
    >
      <div className="flex items-center gap-2.5 text-xs font-semibold min-w-0">
        <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
        <span className="break-words">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-4 py-2 min-h-[38px] rounded-full text-xs font-bold bg-red-700 text-white hover:bg-red-800 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
      )}
    </div>
  );
}

export function StoreStripSkeleton({ count = 4 }) {
  return (
    <div className="flex gap-4 overflow-hidden">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-[18px] overflow-hidden border shrink-0 w-[228px] sm:w-[275px]"
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <SkeletonBox className="h-24 w-full rounded-none" />
          <div className="p-3 flex items-start gap-2.5">
            <SkeletonBox className="w-10 h-6 rounded-lg shrink-0" />
            <div className="flex-1 space-y-2">
              <SkeletonBox className="h-3.5 w-3/4 rounded-md" />
              <SkeletonBox className="h-3 w-1/2 rounded-md" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function CategoryStripSkeleton({ count = 8 }) {
  return (
    <div className="flex items-start justify-between gap-4 overflow-hidden">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex flex-col items-center gap-2 min-w-[78px] sm:min-w-[92px] shrink-0">
          <SkeletonBox className="w-14 h-14 sm:w-16 sm:h-16 rounded-full" />
          <SkeletonBox className="h-3 w-14 rounded-md" />
        </div>
      ))}
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="themed-card rounded-[24px] sm:rounded-[28px] overflow-hidden flex flex-col justify-between">
          <SkeletonBox className="w-full h-36 sm:h-44 rounded-none" />
          <div className="p-3 sm:p-4 space-y-3">
            <div className="space-y-2">
              <SkeletonBox className="h-2.5 w-1/2 rounded-md" />
              <SkeletonBox className="h-4 w-5/6 rounded-md" />
              <SkeletonBox className="h-3 w-1/3 rounded-md" />
            </div>
            <div className="pt-2.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
              <SkeletonBox className="h-5 w-16 rounded-md" />
              <SkeletonBox className="h-9 w-full sm:w-28 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProductDetailSkeleton() {
  return (
    <div className="grid md:grid-cols-2">
      <div className="p-5 space-y-4" data-surface="dark" style={{ backgroundColor: 'var(--bg-noir)' }}>
        <div className="flex justify-between">
          <SkeletonBox className="h-6 w-24 rounded-full" />
          <SkeletonBox className="h-9 w-24 rounded-full" />
        </div>
        <SkeletonBox className="w-full h-64 sm:h-72 rounded-3xl" />
        <div className="flex justify-center gap-2">
          <SkeletonBox className="w-12 h-12 rounded-xl" />
          <SkeletonBox className="w-12 h-12 rounded-xl" />
          <SkeletonBox className="w-12 h-12 rounded-xl" />
        </div>
      </div>
      <div className="p-5 sm:p-6 space-y-4">
        <SkeletonBox className="h-3 w-1/3 rounded-md" />
        <SkeletonBox className="h-8 w-4/5 rounded-xl" />
        <SkeletonBox className="h-16 w-full rounded-2xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <SkeletonBox className="h-8 rounded-xl" />
          <SkeletonBox className="h-8 rounded-xl" />
        </div>
        <SkeletonBox className="h-14 w-full rounded-2xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
          <SkeletonBox className="h-12 rounded-full" />
          <SkeletonBox className="h-12 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function OrdersListSkeleton({ count = 2 }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="themed-card rounded-[28px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="space-y-2 flex-1 min-w-[200px]">
              <SkeletonBox className="h-5 w-48 rounded-md" />
              <SkeletonBox className="h-3 w-64 max-w-full rounded-md" />
            </div>
            <SkeletonBox className="h-7 w-20 rounded-md" />
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 7 }).map((__, idx) => (
              <SkeletonBox key={idx} className="h-2 rounded-full" />
            ))}
          </div>
          <div className="space-y-2">
            <SkeletonBox className="h-14 w-full rounded-2xl" />
            <SkeletonBox className="h-14 w-full rounded-2xl" />
          </div>
          <div className="flex flex-wrap gap-2">
            <SkeletonBox className="h-9 w-32 rounded-full" />
            <SkeletonBox className="h-9 w-32 rounded-full" />
            <SkeletonBox className="h-9 w-28 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LiveTrackingSkeleton() {
  return (
    <div className="grid lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 space-y-3">
        <SkeletonBox className="w-full h-56 sm:h-72 lg:h-80 rounded-[24px]" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <SkeletonBox className="h-16 rounded-2xl" />
          <SkeletonBox className="h-16 rounded-2xl" />
          <SkeletonBox className="h-16 rounded-2xl" />
        </div>
      </div>
      <div className="lg:col-span-5 space-y-4">
        <SkeletonBox className="h-20 w-full rounded-2xl" />
        <SkeletonBox className="h-20 w-full rounded-2xl" />
        <SkeletonBox className="h-52 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export function AccountHubSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-3 gap-4">
        <SkeletonBox className="h-36 rounded-[28px]" />
        <SkeletonBox className="h-36 rounded-[28px]" />
        <SkeletonBox className="h-36 rounded-[28px]" />
      </div>
      <div className="grid lg:grid-cols-2 gap-5">
        <SkeletonBox className="h-72 rounded-[28px]" />
        <SkeletonBox className="h-72 rounded-[28px]" />
      </div>
      <SkeletonBox className="h-56 rounded-[28px]" />
    </div>
  );
}

export function CartDrawerSkeleton() {
  return (
    <div className="space-y-4">
      <SkeletonBox className="h-32 w-full rounded-[26px]" />
      <SkeletonBox className="h-52 w-full rounded-[26px]" />
      <SkeletonBox className="h-40 w-full rounded-[26px]" />
    </div>
  );
}
