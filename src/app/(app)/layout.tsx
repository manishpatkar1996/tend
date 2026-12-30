import { Suspense } from 'react';
import { AppShell } from '@/components/shell';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="shell"><aside className="side" aria-label="Sidebar" /><main className="main" /></div>}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
