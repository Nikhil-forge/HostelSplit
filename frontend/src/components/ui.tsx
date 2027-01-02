import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { errorText } from '../api/client';
import { formatPaise } from '../lib/money';

export const inputClass =
  'w-full min-h-11 rounded-lg border border-rule bg-paper-low/90 px-3 py-2 text-base transition-colors placeholder:text-muted/60 focus:border-accent';

const VARIANTS = {
  primary: 'bg-accent text-[#07110f] border-accent hover:bg-accent-strong shadow-[0_0_24px_rgba(105,245,208,0.12)]',
  plain: 'bg-paper-low text-ink border-rule hover:border-accent/50 hover:bg-paper-high',
  danger: 'bg-paper-low text-danger border-danger/50 hover:bg-danger-soft',
};

export function Button({
  variant = 'plain',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-all duration-150 disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block">
    <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
    {children}
  </label>
);

export const SectionTitle = ({ children }: { children: ReactNode }) => (
  <h2 className="border-b border-rule pb-2 text-2xl font-semibold">{children}</h2>
);

/** A signed balance: green when owed to you, red when you owe. */
export function Balance({ paise, className = '' }: { paise: number; className?: string }) {
  const tone = paise < 0 ? 'text-danger' : paise > 0 ? 'text-accent' : 'text-muted';
  return <span className={`${tone} ${className}`}>{paise > 0 ? '+' : ''}{formatPaise(paise)}</span>;
}

export const ErrorText = ({ children }: { children: ReactNode }) =>
  children ? <p role="alert" className="text-sm text-danger">{children}</p> : null;

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="border-b border-rule py-8 text-muted">{children}</p>
);

export const Loading = () => (
  <div role="status" className="divide-y divide-rule">
    <span className="sr-only">Loading…</span>
    {[0, 1, 2].map((row) => (
      <div key={row} className="flex justify-between gap-6 py-4 motion-safe:animate-pulse">
        <div className="w-1/2 space-y-2">
          <div className="h-3 bg-paper-high" />
          <div className="h-2 w-2/3 bg-paper-high" />
        </div>
        <div className="h-3 w-16 bg-paper-high" />
      </div>
    ))}
  </div>
);

export const LoadError = ({ error, retry }: { error: unknown; retry: () => void }) => (
  <div className="my-3 space-y-3 rounded border border-danger/40 bg-danger-soft p-4">
    <ErrorText>{errorText(error)}</ErrorText>
    <Button onClick={retry}>Try again</Button>
  </div>
);
