import React from 'react';
import { Coffee, Wine } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <div
      className="flex items-center gap-0.5 rounded-full p-0.5 border shrink-0"
      style={{
        backgroundColor: 'rgba(255,255,255,0.1)',
        borderColor: 'rgba(255,255,255,0.2)',
      }}
      role="group"
      aria-label="Theme Switcher"
    >
      <button
        type="button"
        onClick={() => setTheme('mocha')}
        title="Mocha theme"
        aria-label="Mocha theme"
        className="relative flex items-center gap-1 px-1.5 sm:px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap"
        style={{
          color: theme === 'mocha' ? '#2B1810' : 'var(--text-on-nav)',
          backgroundColor: theme === 'mocha' ? '#F3EAE0' : 'transparent',
          boxShadow: theme === 'mocha' ? '0 1px 4px rgba(0,0,0,0.22)' : 'none',
        }}
      >
        <Coffee className="w-3 h-3 relative z-10" />
        <span className="relative z-10 hidden sm:inline">Mocha</span>
      </button>

      <button
        type="button"
        onClick={() => setTheme('velvet')}
        title="Velvet theme"
        aria-label="Velvet theme"
        className="relative flex items-center gap-1 px-1.5 sm:px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap"
        style={{
          color: theme === 'velvet' ? '#5A1119' : 'var(--text-on-nav)',
          backgroundColor: theme === 'velvet' ? '#EAE0D0' : 'transparent',
          boxShadow: theme === 'velvet' ? '0 1px 4px rgba(0,0,0,0.22)' : 'none',
        }}
      >
        <Wine className="w-3 h-3 relative z-10" />
        <span className="relative z-10 hidden sm:inline">Velvet</span>
      </button>
    </div>
  );
}

export function PanelBadge({ label }) {
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/15 text-[var(--text-on-nav)]">
      <Sparkles className="w-3 h-3" />
      {label}
    </span>
  );
}
