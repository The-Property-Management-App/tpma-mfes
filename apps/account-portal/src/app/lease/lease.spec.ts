import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService, TpmaUser } from '@tpma/auth';
import { FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService } from '@tpma/ui';
import { Lease } from './lease';

describe('Lease', () => {
  let fixture: ComponentFixture<Lease>;
  let theme: { setOrg: ReturnType<typeof vi.fn> };
  let auth: { user: ReturnType<typeof signal<TpmaUser | null>>; hasEntitlement: ReturnType<typeof vi.fn> };
  let enabledFlags: WritableSignal<Record<string, boolean>>;
  let flags: { isEnabled: ReturnType<typeof vi.fn> };

  const ALL_ON = { 'payments.pay_rent': true, 'maintenance.requests': true };

  async function render(
    opts: { user?: TpmaUser | null; entitlements?: string[]; flags?: Record<string, boolean> } = {},
  ) {
    const entitlements = new Set(opts.entitlements ?? ['payment:create']);
    const user = opts.user === undefined ? { sub: 'u1', roles: ['RESIDENT'], orgs: ['havenwood'] } as TpmaUser : opts.user;
    auth = {
      user: signal<TpmaUser | null>(user),
      hasEntitlement: vi.fn((e: string) => entitlements.has(e)),
    };
    theme = { setOrg: vi.fn() };
    // Signal-backed so tests can flip flags after render, like live updates do.
    enabledFlags = signal(opts.flags ?? ALL_ON);
    flags = {
      isEnabled: vi.fn((key: string, fallback = false) => enabledFlags()[key] ?? fallback),
    };

    await TestBed.configureTestingModule({
      imports: [Lease],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: OrgThemeService, useValue: theme },
        { provide: FeatureFlagsService, useValue: flags },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Lease);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const buttons = (el: HTMLElement) => Array.from(el.querySelectorAll('button'));
  const payButton = (el: HTMLElement) =>
    buttons(el).find((b) => /Pay Rent|Payment Submitted/.test(b.textContent ?? ''));

  it('should create', async () => {
    await render();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it("should apply the user's first org theme on init", async () => {
    await render({ user: { sub: 'u1', roles: ['RESIDENT'], orgs: ['havenwood', 'palmetto-pearl'] } });
    expect(theme.setOrg).toHaveBeenCalledWith('havenwood');
  });

  it('should not set a theme when the user has no orgs', async () => {
    await render({ user: { sub: 'u1', roles: ['RESIDENT'], orgs: [] } });
    expect(theme.setOrg).not.toHaveBeenCalled();
  });

  it('should not set a theme when there is no user', async () => {
    await render({ user: null });
    expect(theme.setOrg).not.toHaveBeenCalled();
  });

  it('should render the lease details', async () => {
    const el = await render();
    expect(el.querySelector('h1')?.textContent).toContain('My Lease');
    expect(el.querySelector('.tpma-card-title')?.textContent).toContain('118 Maple Hollow Ct');
    expect(el.querySelector('.tpma-card-subtitle')?.textContent).toContain('Canton, GA');
    expect(el.textContent).toContain('Jan 1, 2026 – Dec 31, 2026');
    expect(el.textContent).toContain('$2,150.00');
    expect(el.textContent).toContain('Due Jan 1, 2027');
  });

  it('should show the Pay Rent button when the user can create payments', async () => {
    const el = await render({ entitlements: ['payment:create'] });
    expect(auth.hasEntitlement).toHaveBeenCalledWith('payment:create');
    expect(payButton(el)?.textContent?.trim()).toBe('Pay Rent');
    expect(payButton(el)?.disabled).toBe(false);
  });

  it('should hide the Pay Rent button without the payment:create entitlement', async () => {
    const el = await render({ entitlements: [] });
    expect(payButton(el)).toBeUndefined();
    expect(buttons(el).map((b) => b.textContent?.trim())).toEqual(['Request Maintenance']);
  });

  it('should mark rent as paid after clicking Pay Rent', async () => {
    const el = await render();
    payButton(el)?.click();
    await fixture.whenStable();

    const btn = payButton(el);
    expect(btn?.textContent?.trim()).toBe('Payment Submitted');
    expect(btn?.disabled).toBe(true);
    expect(el.textContent).toContain('Paid for Period');
    expect(el.textContent).not.toContain('Due Jan 1, 2027');
  });

  it('should render the Request Maintenance button without any entitlement', async () => {
    const el = await render({ entitlements: [] });
    expect(el.textContent).toContain('Request Maintenance');
  });

  describe('feature flags', () => {
    const disabledNotice = 'Online rent payments are currently disabled.';
    const buttonText = (el: HTMLElement) => buttons(el).map((b) => b.textContent?.trim());

    it('should check both flags with the default (false) fallback', async () => {
      await render();
      expect(flags.isEnabled).toHaveBeenCalledWith('payments.pay_rent');
      expect(flags.isEnabled).toHaveBeenCalledWith('maintenance.requests');
    });

    it('should show both buttons and no notice when both flags are on', async () => {
      const el = await render({ flags: ALL_ON });
      expect(buttonText(el)).toEqual(['Pay Rent', 'Request Maintenance']);
      expect(el.textContent).not.toContain(disabledNotice);
    });

    it('should replace Pay Rent with a notice when payments.pay_rent is off', async () => {
      const el = await render({ flags: { ...ALL_ON, 'payments.pay_rent': false } });
      expect(payButton(el)).toBeUndefined();
      expect(el.textContent).toContain(disabledNotice);
      expect(buttonText(el)).toEqual(['Request Maintenance']);
    });

    it('should hide Request Maintenance when maintenance.requests is off', async () => {
      const el = await render({ flags: { ...ALL_ON, 'maintenance.requests': false } });
      expect(buttonText(el)).toEqual(['Pay Rent']);
    });

    it('should treat flags that are not loaded yet as off', async () => {
      const el = await render({ flags: {} });
      expect(buttons(el)).toEqual([]);
      expect(el.textContent).toContain(disabledNotice);
    });

    it('should not show the payments notice to users who cannot pay rent', async () => {
      const el = await render({ entitlements: [], flags: { ...ALL_ON, 'payments.pay_rent': false } });
      expect(el.textContent).not.toContain(disabledNotice);
      expect(buttonText(el)).toEqual(['Request Maintenance']);
    });

    it('should hide Request Maintenance regardless of entitlements when its flag is off', async () => {
      const el = await render({ entitlements: [], flags: { 'maintenance.requests': false } });
      expect(buttons(el)).toEqual([]);
    });

    it('should react to flags changing after render', async () => {
      const el = await render({ flags: {} });

      enabledFlags.set(ALL_ON);
      await fixture.whenStable();
      expect(buttonText(el)).toEqual(['Pay Rent', 'Request Maintenance']);

      enabledFlags.set({ 'maintenance.requests': true });
      await fixture.whenStable();
      expect(el.textContent).toContain(disabledNotice);
      expect(buttonText(el)).toEqual(['Request Maintenance']);
    });

    it('should keep the paid state when the payments flag is toggled off and on', async () => {
      const el = await render();
      payButton(el)?.click();
      await fixture.whenStable();

      enabledFlags.set({ ...ALL_ON, 'payments.pay_rent': false });
      await fixture.whenStable();
      enabledFlags.set(ALL_ON);
      await fixture.whenStable();

      expect(payButton(el)?.textContent?.trim()).toBe('Payment Submitted');
      expect(payButton(el)?.disabled).toBe(true);
    });
  });
});
