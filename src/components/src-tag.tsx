import { Icon } from './icon';

const SRC: Record<string, [string, string]> = { outlook: ['mail', 'Outlook'], teams: ['chat', 'Teams'], servicenow: ['shield', 'ServiceNow'], coupa: ['file', 'Fund ledger'], cal: ['cal', 'Calendar'], tend: ['spark', 'Tend'] };

export function SrcTag({ app, where }: { app?: string | null; where?: string | null }) {
  if (!app) return null;
  const [icon, name] = SRC[app] ?? ['file', app];
  return <span className="srctag"><Icon name={icon} /> {name}{where && where.toLowerCase() !== name.toLowerCase() ? ', ' + where : ''}</span>;
}
