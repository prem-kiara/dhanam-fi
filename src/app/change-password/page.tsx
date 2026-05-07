'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';

export default function ChangePasswordPage() {
  const router = useRouter();
  const { data, update } = useSession();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (next.length < 8) return setErr('New password must be at least 8 characters.');
    if (next !== confirm) return setErr('Passwords do not match.');
    setLoading(true);
    const res = await fetch('/api/me/change-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ current, next }),
    });
    setLoading(false);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      return setErr(j.error || 'Failed to change password.');
    }
    // Force re-auth so JWT picks up mustChangePassword=false
    await signOut({ callbackUrl: '/login' });
  }

  return (
    <div className="min-h-screen grid place-items-center bg-muted p-4">
      <form onSubmit={onSubmit} className="card card-pad w-full max-w-sm space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Change your password</h2>
          <p className="text-sm text-slate-500">
            Hi {data?.user?.name ?? ''} — set a new password to continue.
          </p>
        </div>
        <div className="space-y-1">
          <label className="label-sm">Current password</label>
          <input className="field" type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="label-sm">New password</label>
          <input className="field" type="password" required value={next} onChange={(e) => setNext(e.target.value)} />
          <p className="text-xs text-slate-500">Min 8 characters. Avoid reusing other site passwords.</p>
        </div>
        <div className="space-y-1">
          <label className="label-sm">Confirm new password</label>
          <input className="field" type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {err && <div className="text-sm text-danger">{err}</div>}
        <button className="btn btn-primary w-full" disabled={loading}>
          {loading ? 'Saving…' : 'Save and continue'}
        </button>
      </form>
    </div>
  );
}
