import type { Config } from 'tailwindcss';

/**
 * Design tokens (see the `--c-*` variables in src/index.css). Every token has a
 * light and a dark value; tints are token + alpha (`bg-money/10`) so they adapt
 * to the theme on their own. Colour carries meaning only: `money` for income and
 * the brand, `down` for a bad change, `warn` for "close to the limit"; everything
 * else is ink, muted, or line.
 */
const token = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"DM Sans Variable"', 'system-ui', 'sans-serif'],
        serif: ['"Lora Variable"', 'Georgia', 'serif'],
      },
      colors: {
        forest: token('forest'),
        'on-forest': token('on-forest'),
        chart: token('chart'),
        page: token('page'),
        card: token('card'),
        soft: token('soft'),
        ink: token('ink'),
        'ink-2': token('ink-2'),
        muted: token('muted'),
        money: token('money'),
        'on-money': token('on-money'),
        up: token('up'),
        down: token('down'),
        warn: token('warn'),
        tip: token('tip'),
        line: 'rgb(var(--c-line) / 0.08)',
        'line-strong': 'rgb(var(--c-line) / 0.15)',
      },
      boxShadow: {
        panel: '0 4px 14px rgb(10 57 43 / .035), 0 1px 2px rgb(10 57 43 / .04)',
        float: '0 22px 52px -14px rgb(10 57 43 / .24), 0 3px 12px rgb(10 57 43 / .06)',
        pop: '0 12px 32px -8px rgb(0 0 0 / .22), 0 0 0 1px rgb(0 0 0 / .06)',
      },
    },
  },
  plugins: [],
};

export default config;
