import React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function Notification({ notification }) {
  if (!notification?.message) return null;

  const isError = notification.type === 'error';
  const isWarning = notification.type === 'warning';
  const toneClass = isError
    ? 'bg-rose-600'
    : isWarning
      ? 'bg-amber-600'
      : 'bg-emerald-600';

  return (
    <div
      data-testid="notification-banner"
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={`fixed top-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-md z-50 px-4 sm:px-5 py-3 rounded-xl shadow-lg text-white text-sm sm:text-base font-medium flex items-center gap-3 transition-all ${toneClass}`}
    >
      {isError || isWarning ? (
        <AlertTriangle className="w-5 h-5 shrink-0" />
      ) : (
        <CheckCircle2 className="w-5 h-5 shrink-0" />
      )}
      <span className="break-words min-w-0">{notification.message}</span>
    </div>
  );
}
