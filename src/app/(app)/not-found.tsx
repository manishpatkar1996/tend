import Link from 'next/link';

/** Shown when a workflow, skill or chat in the URL doesn't exist (or was removed by Reset). */
export default function NotFound() {
  return (
    <div className="scrollarea"><div className="wrap">
      <div className="emptypage">
        <h1>That page isn’t here</h1>
        <p className="sub">The workflow, skill or chat may have been removed, or the demo was reset since you opened the link.</p>
        <div className="row"><Link className="btn pri" href="/">Go to Home</Link><Link className="btn" href="/workflows">See workflows</Link></div>
      </div>
    </div></div>
  );
}
