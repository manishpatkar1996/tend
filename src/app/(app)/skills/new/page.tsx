import Link from 'next/link';

export default function Page() {
  return <div className="scrollarea"><div className="wrap"><Link className="btn ghost" style={{ paddingLeft: 0 }} href="/workflows">All workflows</Link><h1 className="hello">Create a skill</h1><p className="sub">Creating and forking skills arrives in M5.</p></div></div>;
}
