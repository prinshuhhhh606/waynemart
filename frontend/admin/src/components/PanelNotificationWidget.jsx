import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, CheckCircle2, AlertTriangle, Package, ShieldCheck, Sparkles, Wallet, X } from 'lucide-react';

export function formatRelativeTime(iso) {
  if (!iso) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function getNotificationMeta(eventType = '') {
  const type = String(eventType).toUpperCase();
  if (type.includes('ORDER') || type.includes('DISPATCH') || type.includes('DELIVERY')) {
    return { Icon: Package, badgeBg: 'bg-orange-100 text-orange-700', label: 'Dispatch & Orders' };
  }
  if (type.includes('SETTLEMENT') || type.includes('WALLET') || type.includes('PAYMENT') || type.includes('REFUND')) {
    return { Icon: Wallet, badgeBg: 'bg-emerald-100 text-emerald-700', label: 'Finance' };
  }
  if (type.includes('APPROVED') || type.includes('REJECTED') || type.includes('SECURITY') || type.includes('KYC') || type.includes('PRODUCT')) {
    return { Icon: ShieldCheck, badgeBg: 'bg-amber-100 text-amber-800', label: 'Governance' };
  }
  return { Icon: Sparkles, badgeBg: 'bg-stone-200 text-stone-700', label: 'Platform' };
}

export function PanelNotificationBell({
  open,
  onToggle,
  onClose,
  notifications = [],
  unreadCount = 0,
  onMarkRead,
  onMarkAllRead,
  onSelectNotification,
  subtitle = 'Command & dispatch alerts',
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
        title="Notifications"
        className="relative w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-colors"
      >
        <Bell className="w-3.5 h-3.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-orange-500 text-white text-[9px] font-extrabold flex items-center justify-center shadow">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="absolute right-0 top-full mt-2.5 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl shadow-2xl border z-50 overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <div
            className="px-4 py-3 border-b flex items-center justify-between gap-2"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold tracking-tight">Notifications</span>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-orange-500 text-white">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <div className="text-[10px] opacity-65 truncate">{subtitle}</div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold text-emerald-700 bg-emerald-100 hover:bg-emerald-200 cursor-pointer"
                >
                  <CheckCheck className="w-3 h-3" /> Mark all
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close notifications"
                className="w-7 h-7 rounded-full hover:bg-black/10 flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="px-3 py-2 border-b flex items-center gap-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
            {[
              { id: 'ALL', label: `All (${notifications.length})` },
              { id: 'UNREAD', label: `Unread (${unreadCount})` },
            ].map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setFilter(tabItem.id)}
                className={`px-3 py-1 rounded-full text-[10px] font-bold cursor-pointer transition-colors ${
                  filter === tabItem.id ? 'bg-orange-500 text-white' : 'bg-black/5 opacity-80 hover:opacity-100'
                }`}
              >
                {tabItem.label}
              </button>
            ))}
          </div>

          {visibleList.length === 0 ? (
            <div className="px-4 py-8 text-center space-y-1.5">
              <div className="w-9 h-9 mx-auto rounded-full bg-black/5 flex items-center justify-center opacity-50">
                <Bell className="w-4 h-4" />
              </div>
              <div className="text-xs font-bold">
                {filter === 'UNREAD' ? 'No unread alerts' : 'No notifications yet'}
              </div>
              <p className="text-[11px] opacity-65">Approvals, escalations, and alerts appear here.</p>
            </div>
          ) : (
            <div className="divide-y max-h-80 overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
              {visibleList.map((n) => {
                const { Icon, badgeBg, label } = getNotificationMeta(n.eventType);
                const text = n.body || n.message || n.text || '';
                return (
                  <button
                    key={n._id || n.id}
                    type="button"
                    onClick={() => {
                      if (!n.isRead) onMarkRead?.(n._id || n.id);
                      onSelectNotification?.(n);
                    }}
                    className={`w-full text-left px-3.5 py-3 flex items-start gap-2.5 transition-colors cursor-pointer ${
                      n.isRead ? 'opacity-70 hover:opacity-100' : 'bg-orange-500/10 hover:bg-orange-500/15'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${badgeBg}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold truncate">{n.title || label}</span>
                        <span className="text-[10px] opacity-60 shrink-0">{formatRelativeTime(n.createdAt)}</span>
                      </div>
                      {text && <p className="text-[11px] opacity-85 line-clamp-2 leading-snug">{text}</p>}
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <span className="text-[9px] font-bold uppercase tracking-wider opacity-60">{label}</span>
                        {!n.isRead && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" aria-label="Unread" />}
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

export function PanelToast({ message, onDismiss }) {
  if (!message) return null;
  const lower = String(message).toLowerCase();
  const isError =
    lower.includes('error') ||
    lower.includes('failed') ||
    lower.includes('unable') ||
    lower.includes('invalid') ||
    lower.includes('denied') ||
    lower.includes('rejected') ||
    lower.includes('blocked');

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-20 right-4 z-50 px-4 py-2.5 rounded-2xl text-xs font-bold text-white shadow-2xl border border-white/15 flex items-center gap-2.5 max-w-[calc(100vw-2rem)]"
      style={{ backgroundColor: 'var(--bg-noir)' }}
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
