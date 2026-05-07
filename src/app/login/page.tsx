'use client';
import { signIn } from 'next-auth/react';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get('callbackUrl') ?? '/dashboard';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    const res = await signIn('credentials', {
      username,
      password,
      redirect: false,
      callbackUrl,
    });
    setLoading(false);
    if (!res?.ok) {
      setErr('Invalid username or password.');
      return;
    }
    router.replace(res.url ?? callbackUrl);
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-brand text-white">
      {/* Left brand panel */}
      <div className="hidden lg:flex flex-col justify-between p-10 bg-brand-900">
        <div className="flex items-center gap-3">
          <span className="inline-block h-10 w-10 rounded-md bg-gold text-brand text-lg font-black grid place-items-center">D</span>
          <div>
            <div className="font-semibold leading-tight">Dhanam FI</div>
            <div className="text-xs text-white/60">Field Inspection &amp; LAP Credit Analysis</div>
          </div>
        </div>
        <div className="space-y-4">
          <h1 className="text-3xl font-semibold leading-tight">
            Standardized field inspections.
            <br />
            Disciplined credit decisions.
          </h1>
          <p className="text-white/70 text-sm max-w-md">
            Dynamic questionnaires, geo-tagged photos, FOIR-driven analysis and a 6-page LAP credit
            report — built for Dhanam Investment and Finance Private Limited.
          </p>
        </div>
        <p className="text-xs text-white/50">© Dhanam Investment and Finance Private Limited</p>
      </div>

      {/* Right login form */}
      <div className="bg-white text-foreground flex items-center justify-center p-6">
        <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4">
          <div className="lg:hidden flex items-center gap-2 mb-4">
            <span className="inline-block h-8 w-8 rounded bg-brand text-gold text-sm font-black grid place-items-center">D</span>
            <span className="font-semibold">Dhanam FI</span>
          </div>
          <div>
            <h2 className="text-xl font-semibold">Sign in</h2>
            <p className="text-sm text-slate-500">Use your assigned username or email.</p>
          </div>
          <div className="space-y-1">
            <label className="label-sm">Username or email</label>
            <input
              className="field"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
            />
          </div>
          <div className="space-y-1">
            <label className="label-sm">Password</label>
            <input
              className="field"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {err && <div className="text-sm text-danger">{err}</div>}
          <button className="btn btn-primary w-full" type="submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
          <p className="text-xs text-slate-500 text-center pt-2">
            Trouble signing in? Contact your branch admin or system administrator.
          </p>
        </form>
      </div>
    </div>
  );
}
