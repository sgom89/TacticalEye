/** @type {import('tailwindcss').Config} */

// Colores semánticos respaldados por variables CSS (ver src/index.css).
// Permiten que un mismo className funcione en tema claro y oscuro.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        // "white" actúa como color de texto/superficie fuerte: claro en oscuro, oscuro en claro.
        white: token('ink'),
        slate: {
          100: token('slate-100'),
          200: token('slate-200'),
          300: token('slate-300'),
          400: token('slate-400'),
          500: token('slate-500'),
          600: token('slate-600'),
          700: token('slate-700'),
        },
        emerald: {
          100: token('emerald-100'),
          200: token('emerald-200'),
          300: token('emerald-300'),
          400: token('emerald-400'),
          500: token('emerald-500'),
        },
        cyan: {
          100: token('cyan-100'),
          200: token('cyan-200'),
          300: token('cyan-300'),
          400: token('cyan-400'),
          500: token('cyan-500'),
        },
        sky: {
          100: token('sky-100'),
          200: token('sky-200'),
          300: token('sky-300'),
          400: token('sky-400'),
          500: token('sky-500'),
        },
        rose: {
          100: token('rose-100'),
          200: token('rose-200'),
          300: token('rose-300'),
          400: token('rose-400'),
          500: token('rose-500'),
        },
        amber: {
          100: token('amber-100'),
          200: token('amber-200'),
          300: token('amber-300'),
          400: token('amber-400'),
          500: token('amber-500'),
        },
        violet: {
          100: token('violet-100'),
          200: token('violet-200'),
          300: token('violet-300'),
          400: token('violet-400'),
          500: token('violet-500'),
        },
        red: {
          500: token('red-500'),
          600: token('red-600'),
        },
      },
    },
  },
  plugins: [],
}
