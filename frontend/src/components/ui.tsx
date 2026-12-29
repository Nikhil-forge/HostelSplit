import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { errorText } from '../api/client';

export const inputClass =
  'w-full rounded border border-neutral-300 bg-white px-3 py-2 text-base focus:border-accent focus:outline-2 focus:outline-accent';

const VARIANTS = {
  primary: 'bg-accent text-white border-accent',
  plain: 'bg-white text-neutral-800 border-neutral-300',
  danger: 'bg-white text-danger border-neutral-300',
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
      className={`rounded border px-3 py-2 text-sm font-medium disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block">
    <span className="mb-1 block text-sm text-neutral-600">{label}</span>
    {children}
  </label>
);

export const ErrorText = ({ children }: { children: ReactNode }) =>
  children ? <p role="alert" className="text-sm text-danger">{children}</p> : null;

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="py-6 text-center text-neutral-600">{children}</p>
);

export const Loading = () => <Empty>Loading…</Empty>;

export const LoadError = ({ error, retry }: { error: unknown; retry: () => void }) => (
  <div className="space-y-2 py-3">
    <ErrorText>{errorText(error)}</ErrorText>
    <Button onClick={retry}>Try again</Button>
  </div>
);
