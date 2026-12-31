'use client';
import { Suspense, useActionState } from 'react';
import { useSearchParams } from 'next/navigation';
import { login } from '../actions';
import { DotField } from '@/components/dot-field';

function LoginForm() {
  const [state, action, pending] = useActionState(login, null as null | { error?: string });
  const next = useSearchParams().get('next') ?? '';
  return (
    <form action={action} style={{ display: 'grid', gap: 10, marginTop: 20 }}>
      <input type="hidden" name="next" value={next} />
      <input className="search" type="password" name="password" aria-label="Password" placeholder="Password" autoFocus />
      {state?.error && <p className="note" role="alert" style={{ color: 'var(--red)' }}>{state.error}</p>}
      <button className="btn pri" style={{ justifyContent: 'center' }} disabled={pending}>Enter</button>
    </form>
  );
}

export default function Login() {
  return (
    <main className="scrollarea loginwrap" style={{ height: '100vh' }}>
      <DotField gap={16} accents={28} from="edges" />
      <div className="wrap" style={{ paddingTop: '18vh', maxWidth: 420 }}>
        <p className="kicker">Workflows that get better every day</p>
        <h1 className="hello">Tend</h1>
        <p className="sub">A demo with made-up data. Enter the password you were given.</p>
        <Suspense fallback={<div style={{ height: 96, marginTop: 20 }} />}><LoginForm /></Suspense>
      </div>
    </main>
  );
}
