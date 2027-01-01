/** A cost for people to read: under a cent shows as a fraction of a cent. Safe to import in client components. */
export const money = (usd: number) => (usd < 0.01 ? `${(usd * 100).toFixed(2)}\u00a2` : `$${usd.toFixed(usd < 1 ? 3 : 2)}`);

/** A title in quotes, unless it already quotes someone (Priya: “Did it settle?”), which would read as quotes inside quotes. */
export const quoted = (title: string) => (/[“”"]/.test(title) ? title : `\u201c${title}\u201d`);
