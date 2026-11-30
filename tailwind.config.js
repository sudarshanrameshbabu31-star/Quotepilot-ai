/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Plus Jakarta Sans',
          'Noto Sans Tamil',
          'Noto Sans Devanagari',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
      },
      colors: {
        desk: '#F3F5F8',
        ink: {
          DEFAULT: '#0E1A2B',
          muted: '#4B5B70',
          subtle: '#708096',
        },
        tealbrand: {
          50: '#E6F3F4',
          100: '#C5E4E7',
          200: '#94CBD1',
          600: '#0A5C66',
          700: '#084A52',
          800: '#06383E',
          900: '#04282D',
        },
      },
    },
  },
  plugins: [],
};
