import React, { createContext, useContext, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Coffee, Wine } from 'lucide-react';

export type ThemeMode = 'mocha' | 'velvet';
const ThemeContext = createContext<{ theme: ThemeMode; setTheme: (t: ThemeMode) => void }>({
  theme: 'mocha',
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(() => (localStorage.getItem('waynemart_theme') === 'velvet' ? 'velvet' : 'mocha'));
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('waynemart_theme', theme);
  }, [theme]);
  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function ThemeSwitcher() {
  const { theme, setTheme } = useContext(ThemeContext);
  return (
    <div className="flex items-center gap-1 rounded-full p-1 border border-white/20 bg-white/10">
      {[
        { id: 'mocha' as const, label: 'Mocha', icon: Coffee, activeText: '#2B1810', activeBg: '#F3EAE0' },
        { id: 'velvet' as const, label: 'Velvet', icon: Wine, activeText: '#5A1119', activeBg: '#EAE0D0' },
      ].map((opt) => {
        const Icon = opt.icon;
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTheme(opt.id)}
            className="relative flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer"
            style={{ color: active ? opt.activeText : 'var(--text-on-nav)' }}
          >
            {active && (
              <motion.span
                layoutId="delivery-theme-pill"
                className="absolute inset-0 rounded-full"
                style={{ backgroundColor: opt.activeBg }}
              />
            )}
            <Icon className="w-3.5 h-3.5 relative z-10" />
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
