import type { Config } from 'tailwindcss';
export default { darkMode: 'class', content: ['./src/**/*.{ts,tsx}'], theme: { extend: { colors: { primary: '#6366F1', violet: '#8B5CF6', ink: '#18181B' }, fontFamily: { sans: ['Inter Variable', 'Inter', 'sans-serif'] } } }, plugins: [] } satisfies Config;
