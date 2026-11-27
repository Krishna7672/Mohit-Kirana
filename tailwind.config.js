/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Kirana Legacy Theme Palette
        kirana: {
          50: '#f0fdf6',
          100: '#dcfce9',
          200: '#bbf7d4',
          300: '#86efb7',
          400: '#34d38c',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b',
          950: '#022c22',
        },
        accent: {
          amber: '#f59e0b',
          emerald: '#10b981',
          gold: '#f59e0b',
          honey: '#d97706',
        },
        // Stitch Kirana Modern UI Color System
        "primary": "#003820",
        "primary-container": "#0f5132",
        "primary-fixed": "#b0f1c7",
        "primary-fixed-dim": "#95d4ac",
        "on-primary": "#ffffff",
        "on-primary-container": "#84c39b",
        "on-primary-fixed": "#002111",
        "on-primary-fixed-variant": "#0f5132",
        "inverse-primary": "#95d4ac",

        "secondary": "#006c49",
        "secondary-container": "#6cf8bb",
        "secondary-fixed": "#6ffbbe",
        "secondary-fixed-dim": "#4edea3",
        "on-secondary": "#ffffff",
        "on-secondary-container": "#00714d",
        "on-secondary-fixed": "#002113",
        "on-secondary-fixed-variant": "#005236",

        "tertiary": "#4d2600",
        "tertiary-container": "#6e3900",
        "tertiary-fixed": "#ffdcc3",
        "tertiary-fixed-dim": "#ffb77d",
        "on-tertiary": "#ffffff",
        "on-tertiary-container": "#ff9e47",
        "on-tertiary-fixed": "#2f1500",
        "on-tertiary-fixed-variant": "#6e3900",

        "surface": "#faf8ff",
        "surface-bright": "#faf8ff",
        "surface-dim": "#d2d9f4",
        "surface-tint": "#2d6a48",
        "surface-variant": "#dae2fd",
        "surface-container": "#eaedff",
        "surface-container-low": "#f2f3ff",
        "surface-container-lowest": "#ffffff",
        "surface-container-high": "#e2e7ff",
        "surface-container-highest": "#dae2fd",
        "inverse-surface": "#283044",
        "inverse-on-surface": "#eef0ff",

        "on-surface": "#131b2e",
        "on-surface-variant": "#404942",
        "background": "#faf8ff",
        "on-background": "#131b2e",

        "outline": "#707971",
        "outline-variant": "#c0c9c0",

        "error": "#ba1a1a",
        "error-container": "#ffdad6",
        "on-error": "#ffffff",
        "on-error-container": "#93000a",
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'Noto Sans Devanagari', 'system-ui', '-apple-system', 'sans-serif'],
        headline: ['Plus Jakarta Sans', 'Noto Sans Devanagari', 'sans-serif'],
        body: ['Inter', 'Noto Sans Devanagari', 'sans-serif'],
        numeric: ['Plus Jakarta Sans', 'Inter', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
