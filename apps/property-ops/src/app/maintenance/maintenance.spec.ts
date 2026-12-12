import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OrgThemeService } from '@tpma/ui';
import { Maintenance } from './maintenance';

describe('Maintenance', () => {
  let fixture: ComponentFixture<Maintenance>;
  let theme: OrgThemeService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Maintenance],
    }).compileComponents();

    theme = TestBed.inject(OrgThemeService);
  });

  afterEach(() => theme.setOrg(null));

  async function render(org: string | null) {
    theme.setOrg(org);
    fixture = TestBed.createComponent(Maintenance);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const tickets = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('mat-card')).map((card) => ({
      issue: card.querySelector('mat-card-title')?.textContent?.trim(),
      property: card.querySelector('mat-card-subtitle')?.textContent?.trim(),
      chips: Array.from(card.querySelectorAll('mat-chip')).map((c) => c.textContent?.trim()),
      action: card.querySelector('button')?.textContent?.trim(),
    }));

  const cardFor = (el: HTMLElement, issue: string) =>
    Array.from(el.querySelectorAll('mat-card')).find((c) =>
      c.querySelector('mat-card-title')?.textContent?.includes(issue)
    ) as HTMLElement;

  it('should create', async () => {
    await render(null);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the heading', async () => {
    const el = await render(null);
    expect(el.querySelector('h1')?.textContent).toContain('Maintenance Queue');
  });

  it('should show "All" and every ticket when no org is active', async () => {
    const el = await render(null);
    expect(el.textContent).toContain('Active org: All');
    expect(tickets(el).map((t) => t.issue)).toEqual([
      'Patio slider lock sticks',
      'Kitchen faucet slow drip',
      'Garage keypad battery low',
    ]);
  });

  it('should only show havenwood tickets when havenwood is active', async () => {
    const el = await render('havenwood');
    expect(el.textContent).toContain('Active org: havenwood');
    expect(tickets(el)).toEqual([
      { issue: 'Kitchen faucet slow drip', property: '118 Maple Hollow Ct', chips: ['Normal', 'Open'], action: 'Mark Resolved' },
      { issue: 'Garage keypad battery low', property: '118 Maple Hollow Ct', chips: ['Normal', 'Open'], action: 'Mark Resolved' },
    ]);
  });

  it('should only show palmetto-pearl tickets when palmetto-pearl is active', async () => {
    const el = await render('palmetto-pearl');
    expect(tickets(el)).toEqual([
      { issue: 'Patio slider lock sticks', property: 'Emerald Dune Villa', chips: ['High', 'Open'], action: 'Mark Resolved' },
    ]);
  });

  it('should show no tickets for an org without data', async () => {
    const el = await render('some-other-org');
    expect(tickets(el)).toEqual([]);
  });

  it('should resolve a ticket when Mark Resolved is clicked', async () => {
    const el = await render(null);
    cardFor(el, 'Kitchen faucet slow drip').querySelector('button')?.click();
    await fixture.whenStable();

    const card = cardFor(el, 'Kitchen faucet slow drip');
    expect(card.textContent).toContain('Resolved');
    expect(card.querySelector('button')?.textContent?.trim()).toBe('Reopen');
  });

  it('should only change the clicked ticket', async () => {
    const el = await render(null);
    cardFor(el, 'Kitchen faucet slow drip').querySelector('button')?.click();
    await fixture.whenStable();

    expect(tickets(el).map((t) => t.action)).toEqual(['Mark Resolved', 'Reopen', 'Mark Resolved']);
  });

  it('should reopen a resolved ticket when clicked again', async () => {
    const el = await render(null);
    const click = async () => {
      cardFor(el, 'Patio slider lock sticks').querySelector('button')?.click();
      await fixture.whenStable();
    };

    await click();
    await click();

    const card = tickets(el).find((t) => t.issue === 'Patio slider lock sticks');
    expect(card?.chips).toEqual(['High', 'Open']);
    expect(card?.action).toBe('Mark Resolved');
  });

  it('should keep ticket status when the active org changes', async () => {
    const el = await render(null);
    cardFor(el, 'Garage keypad battery low').querySelector('button')?.click();
    await fixture.whenStable();

    theme.setOrg('havenwood');
    await fixture.whenStable();

    expect(tickets(el).map((t) => t.action)).toEqual(['Mark Resolved', 'Reopen']);
  });

  it('should not share ticket state between component instances', async () => {
    const el = await render(null);
    cardFor(el, 'Patio slider lock sticks').querySelector('button')?.click();
    await fixture.whenStable();

    const second = TestBed.createComponent(Maintenance);
    await second.whenStable();
    expect(tickets(second.nativeElement).map((t) => t.action)).toEqual([
      'Mark Resolved',
      'Mark Resolved',
      'Mark Resolved',
    ]);
  });
});
