import { useState } from 'react';

// Illustrative snapshots only. No account data is loaded on the public page.
const EXAMPLES = [
  {
    period: 'This month', change: '12.8%', income: '$5,500.00', expenses: '$2,720.00',
    labels: ['1', '5', '10', '15', '20', '25', '30'],
    path: 'M0 102 Q8 102 16 95 T32 92 T48 90 L65 74 Q72 68 80 70 L93 75 Q100 77 108 72 L124 62 Q130 59 135 63 L152 73 Q158 76 165 72 L182 62 Q191 56 197 47 T212 42 L223 46 Q230 48 235 45 L247 40 Q255 36 262 43 L276 54 Q282 58 289 55 L310 43 Q317 39 324 40 T335 36 L348 24 Q355 17 364 21 L375 26 Q383 30 390 25 L408 13',
  },
  {
    period: 'This year', change: '35.8%', income: '$40,500.00', expenses: '$34,052.00',
    labels: ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov', 'Dec'],
    path: 'M0 105 Q22 92 32 95 T53 90 L81 70 Q89 65 99 71 L118 84 Q125 90 134 83 L160 58 Q172 46 181 51 L195 60 Q203 65 216 60 L238 51 Q248 46 254 38 T271 33 L288 36 Q296 38 307 32 L324 20 Q332 16 342 23 L356 34 Q366 42 376 35 L408 13',
  },
] as const;

export function BalancePreview() {
  const [index, setIndex] = useState(0);
  const [hidden, setHidden] = useState(false);
  const example = EXAMPLES[index] ?? EXAMPLES[0];
  const amount = (text: string) => hidden ? '••••••' : text;
  const now = new Date();
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const month = now.toLocaleString('en-AU', { month: 'short' });

  return (
    <figure aria-label="Example account overview" className="relative mx-auto w-full max-w-[33rem] pb-14 pr-2 sm:pr-12">
      <div className="rounded-[26px] border border-card/80 bg-card/95 px-4 py-5 shadow-float backdrop-blur-lg sm:px-8 sm:py-7">
        <div className="flex items-center justify-between">
          <div className="flex items-center whitespace-nowrap text-[13px] font-medium text-ink-2 sm:text-base">
            Sample balance
            <button type="button" aria-label={hidden ? 'Show example amounts' : 'Hide example amounts'} onClick={() => setHidden(!hidden)} className="-my-2 grid size-11 max-[359px]:-mx-1 place-items-center text-muted hover:text-money">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-[18px]">
                <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" /><circle cx="12" cy="12" r="3" />
                {hidden && <path d="m3 3 18 18" />}
              </svg>
            </button>
          </div>
          <label className="relative -my-1 grid h-11 items-center">
            <span className="sr-only">Example period</span>
            <select className="appearance-none rounded-full border border-line-strong bg-card py-2 pl-3 pr-8 text-xs font-medium text-ink sm:text-[13px]" aria-label="Example period" value={index} onChange={e => setIndex(Number(e.target.value))}>
              {EXAMPLES.map(({ period }, i) => <option key={period} value={i}>{period}</option>)}
            </select>
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="pointer-events-none absolute right-3 size-3.5"><path d="m3 6 5 5 5-5" /></svg>
          </label>
        </div>
        <div className="mt-1 flex items-center gap-3">
          <strong className="text-[clamp(1.65rem,8.2vw,2.65rem)] font-semibold leading-tight tracking-[-0.055em]">{amount('$24,450.00')}</strong>
          <span className="inline-flex items-center gap-1 rounded-full bg-chart/10 px-2 py-1 text-xs font-semibold text-money sm:text-sm">
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-3.5"><path d="m2 11 5-5 3 3 5-6m-5 0h5v5" /></svg>
            {example.change}
          </span>
        </div>
        <svg aria-hidden="true" viewBox="-8 0 424 120" className="mt-4 w-full overflow-visible text-chart">
          <defs>
            <linearGradient id="balance-fill" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".27" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0 15H408 M0 47H408 M0 79H408 M0 111H408" className="stroke-ink/10" strokeDasharray="4 5" />
          <path fill="url(#balance-fill)" d={example.path + ' V120H0Z'} />
          <path fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" d={example.path} />
          <circle cx="408" cy="13" r="11" fill="currentColor" opacity=".16" />
          <circle cx="408" cy="13" r="6" fill="currentColor" strokeWidth="2" className="stroke-card" />
        </svg>
        <div className="flex justify-between text-[10px] text-muted sm:text-xs">
          {example.labels.map((label, i) => <span key={label}>{index === 0 && i === 0 ? month + ' ' : ''}{index === 0 && i === 6 ? monthEnd : label}</span>)}
        </div>
        <dl className="mb-3 mt-5 grid grid-cols-2 divide-x divide-line border-t border-line pt-5 sm:mb-4" aria-live="polite">
          {([['Income', example.income], ['Expenses', example.expenses]] as const).map(([label, value], i) => (
            <div key={label} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 last:pl-3 sm:gap-x-3 sm:last:pl-6">
              <dt className="contents">
                <span className={`row-span-2 grid size-7 place-items-center rounded-full sm:size-10 ${i ? 'bg-down/10 text-down' : 'bg-chart/10 text-money'}`}>
                  <svg aria-hidden="true" viewBox="0 0 20 20" stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`size-4 sm:size-5 ${i ? '' : 'rotate-180'}`}><path d="M4 16 16 4M5 4h11v11" /></svg>
                </span>
                <span className="text-xs text-muted sm:text-sm">{label}</span>
              </dt>
              <dd className="text-[13px] font-bold tracking-tight sm:text-lg">{amount(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <figcaption className="absolute bottom-0 right-0 flex items-center gap-3 rounded-[20px] border border-card/80 bg-card/95 px-4 py-3 shadow-float backdrop-blur-lg sm:gap-4 sm:px-5 sm:py-4">
        <div className="relative grid size-12 place-items-center text-xs font-bold sm:size-[60px] sm:text-sm">
          <svg aria-hidden="true" className="absolute inset-0 -rotate-90" viewBox="0 0 60 60" fill="none" strokeWidth="6">
            <circle cx="30" cy="30" r="26" className="stroke-chart/15" />
            <circle cx="30" cy="30" r="26" pathLength="100" strokeDasharray="68 100" strokeLinecap="round" className="stroke-chart" />
          </svg>
          68%
        </div>
        <div>
          <p className="text-xs font-medium text-ink-2 sm:text-sm">Monthly budget</p>
          <p className="mt-0.5 text-sm font-semibold sm:text-lg">{amount('$2,720')} <span className="text-xs font-normal text-muted sm:text-sm">of {amount('$4,000')}</span></p>
        </div>
      </figcaption>
    </figure>
  );
}
