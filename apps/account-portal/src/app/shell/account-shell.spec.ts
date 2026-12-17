import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import axe from 'axe-core';
import { AuthService } from '@tpma/auth';
import { AccountShell } from './account-shell';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

@Component({ template: '<p class="page">page</p>' })
class Page {}

describe('AccountShell', () => {
  let harness: RouterTestingHarness;
  let shell: AccountShell;
  let entitlements: ReturnType<typeof signal<ReadonlySet<string>>>;

  async function render(granted: string[], url = '/account/lease') {
    entitlements = signal<ReadonlySet<string>>(new Set(granted));
    const auth = {
      entitlements,
      hasEntitlement: vi.fn((e: string) => entitlements().has('*') || entitlements().has(e)),
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'account',
            component: AccountShell,
            children: [
              { path: 'lease', component: Page },
              { path: 'stays', component: Page },
              { path: 'statements', component: Page },
            ],
          },
        ]),
        { provide: AuthService, useValue: auth },
      ],
    });

    harness = await RouterTestingHarness.create();
    shell = await harness.navigateByUrl(url, AccountShell);
    await harness.fixture.whenStable();
    return harness.routeNativeElement as HTMLElement;
  }

  const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const tabs = (el: HTMLElement) =>
    Array.from(el.querySelectorAll<HTMLAnchorElement>('a')).map((a) => [text(a), a.getAttribute('href')]);
  const tab = (el: HTMLElement, label: string) =>
    Array.from(el.querySelectorAll<HTMLAnchorElement>('a')).find((a) => text(a) === label)!;

  it('should render a tab per entitlement the user holds', async () => {
    const el = await render(['lease:read', 'reservation:read', 'statement:read']);
    expect(tabs(el)).toEqual([
      ['Leases', '/account/lease'],
      ['Stays', '/account/stays'],
      ['Statements', '/account/statements'],
    ]);
  });

  it('should hide tabs the user is not entitled to', async () => {
    const el = await render(['statement:read'], '/account/statements');
    expect(tabs(el)).toEqual([['Statements', '/account/statements']]);
  });

  it('should show every tab for the * wildcard', async () => {
    const el = await render(['*']);
    expect(tabs(el).map(([label]) => label)).toEqual(['Leases', 'Stays', 'Statements']);
  });

  it('should render the routed page below the tabs', async () => {
    const el = await render(['lease:read']);
    expect(el.querySelector('.page')).not.toBeNull();
  });

  it('should mark only the active tab with aria-current and the brand style', async () => {
    const el = await render(['lease:read', 'reservation:read', 'statement:read'], '/account/stays');
    expect(tab(el, 'Stays').getAttribute('aria-current')).toBe('page');
    expect(tab(el, 'Leases').hasAttribute('aria-current')).toBe(false);
    expect(tab(el, 'Stays').querySelector('span')?.className).toContain('bg-brand ');
    expect(tab(el, 'Leases').querySelector('span')?.className).toContain('bg-brand-softer');
  });

  it('should move the active tab on navigation', async () => {
    const el = await render(['lease:read', 'reservation:read', 'statement:read']);
    tab(el, 'Statements').click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/account/statements');
    expect(tab(el, 'Statements').getAttribute('aria-current')).toBe('page');
    expect(tab(el, 'Leases').hasAttribute('aria-current')).toBe(false);
  });

  it('should hide the decorative tab icons from assistive tech', async () => {
    const el = await render(['*']);
    const icons = Array.from(el.querySelectorAll('svg'));
    expect(icons).toHaveLength(3);
    expect(icons.every((svg) => svg.getAttribute('aria-hidden') === 'true')).toBe(true);
  });

  describe('numberOfBadges', () => {
    const count = () => (shell as unknown as { numberOfBadges: () => number }).numberOfBadges();

    it('should count the account entitlements held', async () => {
      await render(['lease:read', 'statement:read', 'catalog:read']);
      expect(count()).toBe(2);
    });

    it('should count all three for the * wildcard', async () => {
      await render(['*']);
      expect(count()).toBe(3);
    });

    it('should update when entitlements change', async () => {
      await render(['lease:read']);
      entitlements.set(new Set(['lease:read', 'reservation:read']));
      expect(count()).toBe(2);
    });
  });

  it('should add tabs when entitlements arrive later', async () => {
    const el = await render([]);
    expect(tabs(el)).toEqual([]);
    entitlements.set(new Set(['reservation:read']));
    await harness.fixture.whenStable();
    expect(tabs(el).map(([label]) => label)).toEqual(['Stays']);
  });

  it('should have no axe violations', async () => {
    const el = await render(['*']);
    expect(await a11yViolations(el)).toEqual([]);
  });
});
