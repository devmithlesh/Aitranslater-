import type { Config } from 'tailwindcss';

/**
 * Same token system as apps/web. Colors are CSS variables (space-separated RGB)
 * defined in src/styles/pages.css, which swaps light/dark via prefers-color-scheme.
 */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: 'media',
  content: [
    './src/pages/**/*.html',
    './src/popup/**/*.{ts,tsx}',
    './src/options/**/*.{ts,tsx}',
    './src/sidepanel/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        bg: token('bg'),
        surface: token('surface'),
        'surface-2': token('surface-2'),
        border: token('border'),
        'border-strong': token('border-strong'),
        fg: token('fg'),
        muted: token('muted'),
        subtle: token('subtle'),
        brand: {
          DEFAULT: token('brand'),
          fg: token('brand-fg'),
          soft: token('brand-soft'),
          strong: token('brand-strong'),
        },
        accent: token('accent'),
        success: { DEFAULT: token('success'), soft: token('success-soft') },
        warning: { DEFAULT: token('warning'), soft: token('warning-soft') },
        danger: { DEFAULT: token('danger'), soft: token('danger-soft') },
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
      },
      boxShadow: {
        card: '0 1px 2px rgb(var(--shadow) / 0.04), 0 1px 3px rgb(var(--shadow) / 0.06)',
        pop: '0 12px 32px -8px rgb(var(--shadow) / 0.18), 0 4px 12px -4px rgb(var(--shadow) / 0.1)',
        glow: '0 0 0 1px rgb(var(--brand) / 0.25), 0 8px 24px -6px rgb(var(--brand) / 0.45)',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg, rgb(var(--brand)) 0%, rgb(var(--accent)) 100%)',
      },
      transitionTimingFunction: { ios: 'cubic-bezier(0.32, 0.72, 0, 1)' },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.95)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        // A screen sliding in from the right, like a pushed iOS view.
        'push-in': {
          from: { opacity: '0', transform: 'translateX(14px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        'page-in': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: { from: { backgroundPosition: '-200% 0' }, to: { backgroundPosition: '200% 0' } },
      },
      animation: {
        'fade-in': 'fade-in 200ms cubic-bezier(0.32, 0.72, 0, 1)',
        // iOS sheet curve: quick start, long soft settle.
        'slide-up': 'slide-up 360ms cubic-bezier(0.32, 0.72, 0, 1)',
        'scale-in': 'scale-in 260ms cubic-bezier(0.32, 0.72, 0, 1)',
        'push-in': 'push-in 340ms cubic-bezier(0.32, 0.72, 0, 1)',
        'page-in': 'page-in 320ms cubic-bezier(0.32, 0.72, 0, 1)',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
