import React, { useState } from 'react';
import { useNavigate, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import toast from 'react-hot-toast';
import { Zap, CheckCircle2, PlayCircle } from 'lucide-react';
import './LoginPage.css';

const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export default function LoginPage() {
  const { user, login, signup, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [mode, setMode]       = useState(params.get('mode') === 'signup' ? 'signup' : 'signin');
  const [form, setForm]       = useState({ name: '', email: '', password: '' });
  const [loading, setLoading] = useState(null); // 'form' | 'demo' | null
  const [errors, setErrors]   = useState(
    params.get('expired') ? { form: 'Your session ended. Please sign in again.' } : {}
  );

  // Already logged in — go straight to dashboard
  if (user) return <Navigate to="/dashboard" replace />;

  const isSignup = mode === 'signup';

  const switchMode = (m) => {
    setMode(m);
    setErrors({});
  };

  const validate = () => {
    const e = {};
    if (isSignup && !form.name.trim()) e.name = 'Name is required.';
    if (!form.email.trim()) e.email = 'Email is required.';
    else if (!EMAIL_RE.test(form.email.trim())) e.email = 'Enter a valid email address.';
    if (!form.password) e.password = 'Password is required.';
    else if (isSignup && form.password.length < 8) e.password = 'Password must be at least 8 characters.';
    return e;
  };

  const finish = (result, welcome) => {
    if (result.success) {
      toast.success(welcome);
      navigate('/dashboard');
    } else {
      setErrors({ form: result.message, ...result.fields });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});
    setLoading('form');
    const email = form.email.trim();
    const result = isSignup
      ? await signup(form.name.trim(), email, form.password)
      : await login(email, form.password);
    setLoading(null);
    finish(result, isSignup ? 'Account created. Welcome!' : 'Welcome back!');
  };

  const handleDemo = async () => {
    setErrors({});
    setLoading('demo');
    const result = await demoLogin();
    setLoading(null);
    finish(result, 'You are in the shared demo account.');
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name] || errors.form) setErrors((prev) => ({ ...prev, [name]: '', form: '' }));
  };

  const field = (name, label, props) => (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        value={form[name]}
        onChange={handleChange}
        aria-describedby={errors[name] ? `${name}-err` : undefined}
        aria-invalid={!!errors[name]}
        {...props}
      />
      {errors[name] && (
        <span id={`${name}-err`} className="field-error" role="alert">{errors[name]}</span>
      )}
    </div>
  );

  return (
    <div className="login-page">
      <aside className="login-aside" aria-hidden="true">
        <div className="login-brand">
          <span className="logo-mark"><Zap size={16} strokeWidth={2.5} /></span>
          <span>WebTestIQ</span>
        </div>
        <div className="login-aside-body">
          <h2>Quality checks for any website, explained.</h2>
          <ul>
            <li><CheckCircle2 size={16} /> WCAG 2.1 + keyboard accessibility</li>
            <li><CheckCircle2 size={16} /> Broken links, performance and SEO</li>
            <li><CheckCircle2 size={16} /> AI fix suggestions and PDF reports</li>
            <li><CheckCircle2 size={16} /> Your own private history of every run</li>
          </ul>
        </div>
        <p className="login-aside-foot">Playwright · axe-core · Newman · React · Node.js</p>
      </aside>

      <div className="login-card card fade-in" role="main">
        <div className="login-brand login-brand-mobile">
          <span className="logo-mark" aria-hidden="true"><Zap size={16} strokeWidth={2.5} /></span>
          <span>WebTestIQ</span>
        </div>

        <div className="auth-switch" role="group" aria-label="Choose sign in or create account">
          <button type="button" className={!isSignup ? 'active' : ''} aria-pressed={!isSignup} onClick={() => switchMode('signin')}>Sign in</button>
          <button type="button" className={isSignup ? 'active' : ''} aria-pressed={isSignup} onClick={() => switchMode('signup')}>Create account</button>
        </div>

        <h1 className="login-title">{isSignup ? 'Create your account' : 'Sign in'}</h1>
        <p className="login-lead">
          {isSignup
            ? 'Free. Your tests, reports and history are saved to your account.'
            : 'Welcome back. Sign in to run and review tests.'}
        </p>

        {errors.form && (
          <div className="form-error-banner" role="alert">{errors.form}</div>
        )}

        <form onSubmit={handleSubmit} noValidate className="login-form">
          {isSignup && field('name', 'Name', { type: 'text', autoComplete: 'name', placeholder: 'Your name', maxLength: 60 })}
          {field('email', 'Email', { type: 'email', autoComplete: 'email', placeholder: 'you@example.com', inputMode: 'email' })}
          {field('password', 'Password', {
            type: 'password',
            autoComplete: isSignup ? 'new-password' : 'current-password',
            placeholder: isSignup ? 'At least 8 characters' : '••••••••',
          })}

          <button
            type="submit"
            className="btn-submit"
            disabled={!!loading}
            aria-busy={loading === 'form'}
          >
            {loading === 'form'
              ? <><span className="spinner" aria-hidden="true" /> {isSignup ? 'Creating account…' : 'Signing in…'}</>
              : (isSignup ? 'Create Account' : 'Sign In')}
          </button>
        </form>

        <div className="auth-divider"><span>or</span></div>

        <button type="button" id="demo-login-btn" className="btn-demo" onClick={handleDemo} disabled={!!loading} aria-busy={loading === 'demo'}>
          {loading === 'demo' ? <><span className="spinner" aria-hidden="true" /> Opening demo…</> : <><PlayCircle size={16} aria-hidden="true" /> Try the demo — no sign-up</>}
        </button>
        <p className="login-sub text-secondary">
          The demo is a <code>shared</code> account: anyone can see its test runs.
          Create an account to keep your results private.
        </p>
      </div>
    </div>
  );
}
