import { Link } from 'react-router-dom';

export function Brand() {
  return (
    <Link to="/" aria-label="EntraSave home" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[21px] font-bold tracking-[-0.055em] text-ink sm:text-2xl">
      <img src="/brand/logo-mark.svg" alt="" width={40} height={40} className="size-9 sm:size-10 dark:hidden" />
      <img src="/brand/logo-mark-light.svg" alt="" width={40} height={40} className="hidden size-9 sm:size-10 dark:block" />
      <span>Entra<span className="text-money">Save</span></span>
    </Link>
  );
}
