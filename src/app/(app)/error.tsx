'use client';
import { useEffect } from 'react';
import Link from 'next/link';

/** Shown when a page fails to load. Errors from the server arrive with a reference to match the logs. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  const ref = error instanceof Error && 'digest' in error ? String((error as Error & { digest?: string }).digest ?? '') : '';
  return (
    <div className="scrollarea"><div className="wrap">
      <div className="emptypage" role="alert">
        <h1>This page didn’t load</h1>
        <p className="sub">Something went wrong on our side. Your work is saved; try loading the page again.{ref && <> Reference: <code>{ref}</code></>}</p>
        <div className="row"><button className="btn pri" onClick={() => retry()}>Try again</button><Link className="btn" href="/">Go to Home</Link></div>
      </div>
    </div></div>
  );
}
