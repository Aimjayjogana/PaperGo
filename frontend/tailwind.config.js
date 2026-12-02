/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#0F5C3F', dark: '#0A4430', light: '#EAF3EE' },
        gold: { DEFAULT: '#F2B705', dark: '#D9A304' },
        surface: '#F7F8FA',
        ink: '#1A1A1A',
      },
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'] },
      borderRadius: { '2xl': '16px' },
      boxShadow: { soft: '0 2px 12px rgba(15,92,63,0.08)', lift: '0 8px 28px rgba(15,92,63,0.14)' },
    },
  },
  plugins: [],
}
