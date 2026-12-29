/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          purple: '#6D28D9',
          purpleDark: '#5B21B6',
          purpleLight: '#F3E8FF',
          accent: '#8B5CF6',
          navy: '#0F172A',
          navyLight: '#1E1B4B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'Roboto', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(15, 23, 42, 0.06), 0 1px 2px -1px rgba(15, 23, 42, 0.04)',
        modal: '0 20px 50px -12px rgba(15, 23, 42, 0.3)',
      },
    },
  },
  plugins: [],
};
