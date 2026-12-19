import { STATUS_LABELS } from '../lib/format.js';

// Small presentational building blocks used across pages.

const SEVERITY_STYLES = {
  SEV1: 'bg-red-600 text-white',
  SEV2: 'bg-orange-500 text-white',
  SEV3: 'bg-amber-200 text-amber-900',
  SEV4: 'bg-slate-200 text-slate-700',
};

const STATUS_STYLES = {
  open: 'bg-red-50 text-red-700 ring-red-200',
  investigating: 'bg-amber-50 text-amber-800 ring-amber-200',
  identified: 'bg-violet-50 text-violet-700 ring-violet-200',
  monitoring: 'bg-sky-50 text-sky-700 ring-sky-200',
  resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};

export function SeverityBadge({ severity }) {
  return (
    <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-bold tracking-wide ${SEVERITY_STYLES[severity]}`}>
      {severity}
    </span>
  );
}

export function StatusBadge({ status }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function Button({ variant = 'primary', className = '', ...props }) {
  const styles = {
    primary: 'bg-slate-900 text-white hover:bg-slate-700',
    secondary: 'bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-50',
    danger: 'bg-red-600 text-white hover:bg-red-500',
    ghost: 'text-slate-600 hover:text-slate-900 hover:bg-slate-100',
  };
  return (
    <button
      className={`inline-flex items-center justify-center rounded-md px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
      {...props}
    />
  );
}

export function Field({ label, error, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export const inputClass =
  'block w-full rounded-md border-0 px-2.5 py-1.5 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-slate-900';

export function Card({ className = '', ...props }) {
  return <div className={`rounded-lg bg-white p-5 shadow-sm ring-1 ring-slate-200 ${className}`} {...props} />;
}

export function ErrorMessage({ error }) {
  if (!error) return null;
  return (
    <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-inset ring-red-200">
      {error.message}
      {Array.isArray(error.details) && (
        <ul className="mt-1 list-disc pl-5">
          {error.details.map((d) => (
            <li key={d.path + d.message}>{d.path ? `${d.path}: ` : ''}{d.message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PageLoader() {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" aria-label="Loading" />
    </div>
  );
}

export function EmptyState({ children }) {
  return <p className="py-10 text-center text-sm text-slate-500">{children}</p>;
}

// Field-level errors from a VALIDATION_ERROR response, keyed by path.
export function fieldErrors(error) {
  if (!Array.isArray(error?.details)) return {};
  return Object.fromEntries(error.details.map((d) => [d.path, d.message]));
}
