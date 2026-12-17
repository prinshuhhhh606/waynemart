import React from 'react';
import { motion } from 'framer-motion';
import { Sparkles, Coffee, Wine } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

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
        className="relative flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
        style={{ color: theme === 'mocha' ? '#2B1810' : 'var(--text-on-nav)' }}
      >
        {theme === 'mocha' && (
          <motion.span
            layoutId="navbar-theme-pill"
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            className="absolute inset-0 rounded-full"
            style={{ backgroundColor: '#F3EAE0' }}
          />
        )}
        <Coffee className="w-3 h-3 relative z-10" />
        <span className="relative z-10">Mocha</span>
      </button>

      <button
        type="button"
        onClick={() => setTheme('velvet')}
        className="relative flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
        style={{ color: theme === 'velvet' ? '#5A1119' : 'var(--text-on-nav)' }}
      >
        {theme === 'velvet' && (
          <motion.span
            layoutId="navbar-theme-pill"
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            className="absolute inset-0 rounded-full"
            style={{ backgroundColor: '#EAE0D0' }}
          />
        )}
        <Wine className="w-3 h-3 relative z-10" />
        <span className="relative z-10">Velvet</span>
      </button>
    </div>
  );
}

export function PanelBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/15 text-[var(--text-on-nav)]">
      <Sparkles className="w-3 h-3" />
      {label}
    </span>
  );
}
