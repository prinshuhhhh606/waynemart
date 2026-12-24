import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, Package, Wallet, ShieldCheck, Sparkles, X, CheckCircle2, AlertTriangle } from 'lucide-react';

function formatRelativeTime(iso) {
  if (!iso) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function getNotificationMeta(eventType = '') {
  const type = String(eventType).toUpperCase();
  if (type.includes('ORDER') || type.includes('DISPATCH') || type.includes('DELIVERY')) {
    return { Icon: Package, badgeBg: 'bg-orange-100 text-[#FF5200]', label: 'Order' };
  }
  if (type.includes('REFUND') || type.includes('WALLET') || type.includes('PAYMENT') || type.includes('MEMBERSHIP')) {
    return { Icon: Wallet, badgeBg: 'bg-emerald-100 text-emerald-700', label: 'Wallet' };
  }
  if (type.includes('PASSWORD') || type.includes('SECURITY') || type.includes('SESSION')) {
    return { Icon: ShieldCheck, badgeBg: 'bg-slate-200 text-slate-700', label: 'Account' };
  }
  return { Icon: Sparkles, badgeBg: 'bg-amber-100 text-amber-700', label: 'Update' };
}

export function NotificationBell({
  open,
  onToggle,
  onClose,
  notifications = [],
  unreadCount = 0,
  onMarkRead,
  onMarkAllRead,
  onSelectNotification,
}) {
  const [filter, setFilter] = useState('ALL');

  const visibleList = useMemo(() => {
    const source = filter === 'UNREAD' ? notifications.filter((n) => !n.isRead) : notifications;
    return source.slice(0, 15);
  }, [notifications, filter]);

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Notifications"
        className={`relative w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
          open ? 'bg-[#FFF2EB] text-[#FF5200]' : 'hover:bg-[#F4F5F7] text-[#3D4152]'
        }`}
        title="Notifications"
      >
        <Bell className={`w-[18px] h-[18px] ${unreadCount > 0 ? 'text-[#FF5200]' : ''}`} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF5200] text-white text-[9px] font-extrabold flex items-center justify-center shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="absolute right-0 top-full mt-3 w-[min(23rem,calc(100vw-1.5rem))] rounded-2xl shadow-2xl border border-[#E2E2E7] bg-white z-50 text-[#02060C] overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[#F0F0F5] bg-[#FAFAFC] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold tracking-tight">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FFF2EB] text-[#FF5200]">
                  {unreadCount} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold text-[#1BA672] bg-emerald-50 hover:bg-emerald-100 cursor-pointer transition-colors"
                >
                  <CheckCheck className="w-3 h-3" /> Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close notifications"
                className="w-7 h-7 rounded-full hover:bg-black/5 flex items-center justify-center text-[#02060C]/60 hover:text-[#02060C] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="px-3 py-2 border-b border-[#F0F0F5] flex items-center gap-1.5">
            {[
              { id: 'ALL', label: `All (${notifications.length})` },
              { id: 'UNREAD', label: `Unread (${unreadCount})` },
            ].map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setFilter(tabItem.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                  filter === tabItem.id ? 'bg-[#02060C] text-white' : 'bg-[#F4F5F7] text-[#3D4152] hover:bg-[#E2E2E7]'
                }`}
              >
                {tabItem.label}
              </button>
            ))}
          </div>

          {visibleList.length === 0 ? (
            <div className="px-5 py-8 text-center space-y-2">
              <div className="w-10 h-10 mx-auto rounded-full bg-[#F4F5F7] flex items-center justify-center text-[#02060C]/40">
                <Bell className="w-5 h-5" />
              </div>
              <div className="text-xs font-bold text-[#02060C]">
                {filter === 'UNREAD' ? 'No unread notifications' : 'You are all caught up'}
              </div>
              <p className="text-[11px] text-[#02060C]/60">
                Order updates, refunds, and account alerts appear here in real time.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0F0F5] max-h-80 overflow-y-auto">
              {visibleList.map((n) => {
                const { Icon, badgeBg, label } = getNotificationMeta(n.eventType);
                const text = n.body || n.message || '';
                return (
                  <button
                    key={n._id}
                    type="button"
                    onClick={() => {
                      if (!n.isRead) onMarkRead?.(n._id);
                      onSelectNotification?.(n);
                    }}
                    className={`w-full text-left px-3.5 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                      n.isRead ? 'bg-white hover:bg-[#FAFAFC] opacity-75' : 'bg-[#FFF8F4] hover:bg-[#FFF1E8]'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${badgeBg}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-[#02060C] truncate">{n.title}</span>
                        <span className="text-[10px] font-semibold text-[#02060C]/50 shrink-0">
                          {formatRelativeTime(n.createdAt)}
                        </span>
                      </div>
                      {text && <p className="text-[11px] text-[#3D4152] line-clamp-2 leading-snug">{text}</p>}
                      <div className="flex items-center gap-2 pt-0.5">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-[#02060C]/50">{label}</span>
                        {!n.isRead && <span className="w-1.5 h-1.5 rounded-full bg-[#FF5200]" aria-label="Unread" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function NotificationToast({ message, onDismiss }) {
  if (!message) return null;
  const lower = String(message).toLowerCase();
  const isError =
    lower.includes('error') ||
    lower.includes('failed') ||
    lower.includes('unable') ||
    lower.includes('invalid') ||
    lower.includes('could not') ||
    lower.includes('blocked') ||
    lower.includes('denied');

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl text-xs font-bold text-white shadow-2xl border border-white/15 bg-[#02060C]/95 backdrop-blur flex items-center gap-2.5 max-w-[calc(100vw-1.5rem)]"
    >
      {isError ? (
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
      ) : (
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
      )}
      <span className="leading-snug">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-1 rounded-full hover:bg-white/15 cursor-pointer shrink-0 opacity-75 hover:opacity-100"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
