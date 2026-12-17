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
        medical: {
          50: '#f0f9fa',
          100: '#d7f0f4',
          200: '#b3e2ea',
          300: '#7ecbda',
          400: '#42adc3',
          500: '#1b8ea8', // Primary medical teal/blue
          600: '#17748c',
          700: '#175e72',
          800: '#194e5e',
          900: '#194250',
          950: '#0c2b36',
        },
        triage: {
          red: '#dc2626',      // Critical
          orange: '#ea580c',   // Very Urgent
          yellow: '#ca8a04',   // Urgent
          green: '#16a34a',    // Non-urgent
          black: '#1f2937',    // Deceased / Expectant
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      keyframes: {
        'pulse-subtle': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.65' },
        },
        'ping-slow': {
          '0%': { transform: 'scale(1)', opacity: '0.8' },
          '50%': { transform: 'scale(1.3)', opacity: '0.3' },
          '100%': { transform: 'scale(1)', opacity: '0.8' },
        }
      },
      animation: {
        'pulse-subtle': 'pulse-subtle 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'ping-slow': 'ping-slow 2.5s cubic-bezier(0, 0, 0.2, 1) infinite',
      }
    },
  },
  plugins: [],
}

