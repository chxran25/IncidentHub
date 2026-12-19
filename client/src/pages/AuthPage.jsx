import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button, Card, ErrorMessage, Field, inputClass, fieldErrors } from '../components/ui.jsx';

// One component for both /login and /register: same layout, one extra field.
export function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={location.state?.from ?? '/'} replace />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isRegister) await register(form);
      else await login({ email: form.email, password: form.password });
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const errors = fieldErrors(error);

  return (
    <div className="grid min-h-screen place-items-center bg-slate-100 px-4">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 flex items-center justify-center gap-2 text-2xl font-bold text-slate-900">
          <span className="inline-block h-3 w-3 rounded-full bg-red-500" /> IncidentHub
        </h1>
        <Card>
          <h2 className="mb-4 text-lg font-semibold">{isRegister ? 'Create an account' : 'Log in'}</h2>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {isRegister && (
              <Field label="Name" error={errors.name}>
                <input className={inputClass} value={form.name} onChange={set('name')} autoComplete="name" required />
              </Field>
            )}
            <Field label="Email" error={errors.email}>
              <input className={inputClass} type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
            </Field>
            <Field label="Password" error={errors.password}>
              <input
                className={inputClass}
                type="password"
                value={form.password}
                onChange={set('password')}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                required
              />
            </Field>
            {error && !Object.keys(errors).length && <ErrorMessage error={error} />}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Please wait…' : isRegister ? 'Create account' : 'Log in'}
            </Button>
          </form>
        </Card>
        <p className="mt-4 text-center text-sm text-slate-600">
          {isRegister ? (
            <>Already have an account? <Link to="/login" className="font-medium text-slate-900 underline">Log in</Link></>
          ) : (
            <>No account? <Link to="/register" className="font-medium text-slate-900 underline">Register</Link></>
          )}
        </p>
      </div>
    </div>
  );
}
