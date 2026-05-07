import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: '1rem', screens: { '2xl': '1400px' } },
    extend: {
      colors: {
        // Dhanam palette — professional NBFC navy + gold accent
        brand: {
          DEFAULT: '#0B2545',   // deep navy (primary)
          fg: '#FFFFFF',
          50: '#EAF0F8',
          100: '#C8D6EA',
          200: '#9DB3D6',
          300: '#7290C2',
          400: '#476CAE',
          500: '#1F4690',
          600: '#163872',
          700: '#0E2A56',
          800: '#0B2545',
          900: '#071A33',
        },
        gold: {
          DEFAULT: '#C39B3A',
          50:  '#FBF5E6',
          100: '#F4E4B7',
          200: '#E8CB7A',
          300: '#D9B354',
          400: '#C39B3A',
          500: '#A37F2C',
          600: '#80631F',
          700: '#5C4716',
        },
        success: '#0F7B57',
        warning: '#B45309',
        danger:  '#B91C1C',
        muted:   '#F1F4F8',
        border:  '#E1E5EB',
        background: '#FFFFFF',
        foreground: '#0F172A',
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Inter', 'Helvetica', 'Arial', 'sans-serif'],
      },
      borderRadius: { lg: '0.5rem', md: '0.375rem', sm: '0.25rem' },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.05)',
        elevated: '0 4px 12px rgba(15, 23, 42, 0.08)',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
