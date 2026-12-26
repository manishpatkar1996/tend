import Link from 'next/link';

/** Unmatched URLs, outside the app shell. */
export default function NotFound() {
  return (
    <div className="scrollarea" style={{ height: '100vh' }}><div className="wrap"><div className="emptypage">
      <h1>That page isn’t here</h1>
      <p className="sub">Check the link, or start from Home.</p>
      <div className="row"><Link className="btn pri" href="/">Go to Home</Link></div>
    </div></div></div>
  );
}
