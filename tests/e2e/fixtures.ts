import { test as base, expect, type Page } from '@playwright/test';

export { expect };
export type { Page };

/**
 * Every e2e test imports `test` from here. It fails a test that passed on screen but left an
 * uncaught error in the browser or got a 5xx from the server on the way, which a heading check
 * never sees.
 *
 * A test that expects one calls `allowPageError(/pattern/)`. The only one today: after a page
 * that called `notFound()` inside a Suspense boundary, Next reports React #419 when the person
 * moves on (the boundary was finished on the client, which is how a streamed not-found works).
 */
export function allowPageError(pattern: RegExp) {
  test.info().annotations.push({ type: 'allow-page-error', description: pattern.source });
}

export const test = base.extend<{ page: Page }>({
  page: async ({ page }, provide, info) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(`page error on ${page.url()}: ${e.message.slice(0, 300)}`));
    page.on('response', (r) => {
      if (r.status() >= 500) problems.push(`${r.status()} from ${r.request().method()} ${r.url()}`);
    });
    await provide(page);
    const allowed = info.annotations.filter((a) => a.type === 'allow-page-error').map((a) => new RegExp(a.description ?? ''));
    const left = problems.filter((p) => !allowed.some((re) => re.test(p)));
    expect(left, 'uncaught browser errors or server errors during the test').toEqual([]);
  },
});
