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
      colors: {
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
        card: '0 1px 2px rgb(0 0 0 / .04), 0 1px 1px rgb(0 0 0 / .02)',
        pop: '0 12px 32px -8px rgb(0 0 0 / .22), 0 0 0 1px rgb(0 0 0 / .06)',
      },
    },
  },
  plugins: [],
};

export default config;
