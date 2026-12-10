import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client.ts';
import type { UserRole, UserSummary } from '../types.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: UserSummary, token: string) => void;
}

const DEMO_ACCOUNTS: Array<{
  label: string;
  roleLabel: string;
  email: string;
  password: string;
}> = [
  {
    label: 'Blossom',
    roleLabel: 'Attendee',
    email: 'blossom@dsa40.demo',
    password: 'StagepassDemo!1',
  },
  {
    label: 'Chidiebere Nwachukwu',
    roleLabel: 'Attendee (Waitlist)',
    email: 'chidiebere@dsa40.demo',
    password: 'StagepassDemo!1',
  },
  {
    label: 'AKURA BEMGBA JAMES',
    roleLabel: 'Organizer',
    email: 'akura@dsa40.demo',
    password: 'StagepassDemo!1',
  },
  {
    label: 'Abigail Adebayo',
    roleLabel: 'Door Staff',
    email: 'abigail@dsa40.demo',
    password: 'StagepassDemo!1',
  },
];

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('ATTENDEE');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ name, email, password, role });
      onAuthenticated(res.user, res.token);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to complete sign in');
    } finally {
      setBusy(false);
    }
  }

  async function handleDemoLogin(demoEmail: string, demoPassword: string) {
    setError(null);
    setBusy(true);
    try {
      const res = await api.login({ email: demoEmail, password: demoPassword });
      onAuthenticated(res.user, res.token);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Demo sign in failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-zinc-200 p-6 md:p-8 relative">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div className="space-y-3">
            <BrandLogo size="sm" showText={false} />
            <div>
              <h2
                id="auth-modal-title"
                className="text-xl font-semibold tracking-tight text-zinc-950"
              >
                {mode === 'login'
                  ? 'Sign in to DSA Group 40 Project'
                  : 'Create your account'}
              </h2>
              <p className="text-sm text-zinc-600 mt-1">
                Book tickets, manage events, or verify passes at the door.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 text-zinc-500 hover:text-zinc-950 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-md mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-2 px-4 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 py-2 px-4 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Abigail Adebayo"
                className="w-full px-3 py-2.5 text-sm border border-zinc-300 bg-white text-zinc-950 focus:outline-none focus:border-zinc-950"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3 py-2.5 text-sm border border-zinc-300 bg-white text-zinc-950 focus:outline-none focus:border-zinc-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full px-3 py-2.5 text-sm border border-zinc-300 bg-white text-zinc-950 focus:outline-none focus:border-zinc-950"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Account Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2.5 text-sm border border-zinc-300 bg-white text-zinc-950 focus:outline-none focus:border-zinc-950"
              >
                <option value="ATTENDEE">Attendee — Browse, book & manage tickets</option>
                <option value="ORGANIZER">Organizer — Create & manage events</option>
                <option value="STAFF">Staff — Scan QR passes at event doors</option>
              </select>
            </div>
          )}

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] disabled:opacity-50 transition-colors"
          >
            {busy
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In'
              : 'Create Account'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-zinc-200">
          <p className="text-xs font-medium text-zinc-600 mb-3">
            Quick Demo Accounts
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                disabled={busy}
                onClick={() => handleDemoLogin(acct.email, acct.password)}
                className="text-left px-3 py-2 border border-zinc-200 hover:border-zinc-400 transition-colors"
              >
                <div className="text-xs font-medium text-zinc-900 truncate">
                  {acct.label}
                </div>
                <div className="text-[11px] text-zinc-500 truncate">
                  {acct.roleLabel}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
