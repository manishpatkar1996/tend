'use client';
import { useActionState } from 'react';
import { login } from '../actions';

export default function Login() {
  const [state, action, pending] = useActionState(login, null as null | { error?: string });
  return (
    <div className="scrollarea" style={{ height: '100vh' }}>
      <div className="wrap" style={{ paddingTop: '18vh', maxWidth: 420 }}>
        <h1 className="hello">Tend</h1>
        <p className="sub">A demo with made-up data. Enter the password you were given.</p>
        <form action={action} style={{ display: 'grid', gap: 10, marginTop: 20 }}>
          <input className="search" type="password" name="password" aria-label="Password" placeholder="Password" autoFocus />
          {state?.error && <p className="note" style={{ color: 'var(--red)' }}>{state.error}</p>}
          <button className="btn pri" disabled={pending}>Enter</button>
        </form>
      </div>
    </div>
  );
}
