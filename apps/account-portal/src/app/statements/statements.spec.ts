import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService, TpmaUser } from '@tpma/auth';
import { OrgThemeService } from '@tpma/ui';
import { Statements } from './statements';

describe('Statements', () => {
  let fixture: ComponentFixture<Statements>;
  let theme: { setOrg: ReturnType<typeof vi.fn> };
  let user: ReturnType<typeof signal<TpmaUser | null>>;

  const owner = (orgs: string[]): TpmaUser => ({ sub: 'u1', roles: ['OWNER'], orgs });

  async function render(initial: TpmaUser | null) {
    user = signal<TpmaUser | null>(initial);
    theme = { setOrg: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [Statements],
      providers: [
        { provide: AuthService, useValue: { user } },
        { provide: OrgThemeService, useValue: theme },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Statements);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const cards = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('tpma-card')).map((c) => ({
      period: c.querySelector('.tpma-card-title')?.textContent?.trim(),
      property: c.querySelector('.tpma-card-subtitle')?.textContent?.trim(),
      status: c.querySelector('tpma-badge')?.textContent?.trim(),
      variant: c.querySelector('.tpma-badge')?.getAttribute('data-variant'),
    }));

  it('should create', async () => {
    await render(owner(['havenwood']));
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the page heading', async () => {
    const el = await render(owner(['havenwood']));
    expect(el.querySelector('h1')?.textContent).toContain('Owner Statements');
  });

  it("should apply the user's first org theme on init", async () => {
    await render(owner(['palmetto-pearl', 'havenwood']));
    expect(theme.setOrg).toHaveBeenCalledWith('palmetto-pearl');
  });

  it('should not set a theme when there is no user', async () => {
    await render(null);
    expect(theme.setOrg).not.toHaveBeenCalled();
  });

  it("should only show statements for the user's orgs", async () => {
    const el = await render(owner(['havenwood']));
    expect(cards(el).map((c) => c.property)).toEqual(['118 Maple Hollow Ct', '118 Maple Hollow Ct']);
  });

  it('should show statements for every org the user belongs to', async () => {
    const el = await render(owner(['havenwood', 'palmetto-pearl']));
    expect(cards(el)).toHaveLength(4);
  });

  it('should render no statements when there is no user', async () => {
    const el = await render(null);
    expect(cards(el)).toHaveLength(0);
  });

  it('should render no statements for an org without data', async () => {
    const el = await render(owner(['some-other-org']));
    expect(cards(el)).toHaveLength(0);
  });

  it('should render period, amounts and a status badge per statement', async () => {
    const el = await render(owner(['palmetto-pearl']));
    expect(cards(el)).toEqual([
      { period: 'November 2026', property: 'Emerald Dune Villa', status: 'Paid', variant: 'primary' },
      { period: 'December 2026', property: 'Emerald Dune Villa', status: 'Pending', variant: 'accent' },
    ]);
    expect(el.textContent).toContain('$6,800.00');
    expect(el.textContent).toContain('$5,440.00');
  });

  it('should update the list when the user changes', async () => {
    const el = await render(owner(['havenwood']));
    user.set(owner(['palmetto-pearl']));
    await fixture.whenStable();
    expect(cards(el).map((c) => c.property)).toEqual(['Emerald Dune Villa', 'Emerald Dune Villa']);
  });
});
