import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatSlideToggleHarness } from '@angular/material/slide-toggle/testing';
import { FeatureFlag, FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService } from '@tpma/ui';
import { Flags } from './flags';

const flag = (overrides: Partial<FeatureFlag> = {}): FeatureFlag => ({
  org: 'havenwood',
  key: 'payments.pay_rent',
  enabled: true,
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

describe('Flags', () => {
  let fixture: ComponentFixture<Flags>;
  let element: HTMLElement;
  let loader: HarnessLoader;
  let theme: OrgThemeService;
  let flagList: WritableSignal<FeatureFlag[]>;
  let service: {
    flags: WritableSignal<FeatureFlag[]>;
    setFlag: ReturnType<typeof vi.fn>;
  };

  /** Mimics the real service: setFlag updates the list when it resolves. */
  const applyUpdate = (updated: FeatureFlag) =>
    flagList.update((list) => list.map((f) => (f.key === updated.key ? updated : f)));

  const settle = async () => {
    await fixture.whenStable();
  };

  async function render(initial: FeatureFlag[] = [], org: string | null = 'havenwood') {
    theme.setOrg(org);
    flagList.set(initial);
    fixture = TestBed.createComponent(Flags);
    element = fixture.nativeElement;
    loader = TestbedHarnessEnvironment.loader(fixture);
    await settle();
    return element;
  }

  const cards = () =>
    Array.from(element.querySelectorAll('mat-card')).map((card) => {
      const lines = card.querySelectorAll('mat-card-content > div > div');
      return {
        key: lines[0]?.textContent?.trim(),
        updated: lines[1]?.textContent?.trim(),
        label: card.querySelector('mat-slide-toggle')?.textContent?.trim(),
      };
    });
  const toggles = () => loader.getAllHarnesses(MatSlideToggleHarness);
  const subtitle = () => element.querySelector('p')?.textContent?.trim();

  beforeEach(async () => {
    flagList = signal<FeatureFlag[]>([]);
    service = {
      flags: flagList,
      setFlag: vi.fn(async (org: string, key: string, enabled: boolean) => {
        const updated = flag({ org, key, enabled, updatedAt: '2026-06-01T00:00:00.000Z' });
        applyUpdate(updated);
        return updated;
      }),
    };

    await TestBed.configureTestingModule({
      imports: [Flags],
      providers: [{ provide: FeatureFlagsService, useValue: service }],
    }).compileComponents();

    theme = TestBed.inject(OrgThemeService);
  });

  afterEach(() => {
    theme.setOrg(null);
  });

  describe('header', () => {
    it('should create', async () => {
      await render();
      expect(fixture.componentInstance).toBeTruthy();
    });

    it('should render the heading', async () => {
      await render();
      expect(element.querySelector('h1')?.textContent?.trim()).toBe('Feature Flags');
    });

    it('should name the active org in the subtitle', async () => {
      await render([], 'palmetto-pearl');
      expect(subtitle()).toBe('Live org-level flags for palmetto-pearl');
    });

    it('should show a dash when no org is active', async () => {
      await render([], null);
      expect(subtitle()).toBe('Live org-level flags for —');
    });

    it('should follow the active org as it changes', async () => {
      await render([], 'havenwood');
      theme.setOrg('palmetto-pearl');
      await settle();
      expect(subtitle()).toBe('Live org-level flags for palmetto-pearl');
    });
  });

  describe('flag list', () => {
    it('should render no cards when there are no flags', async () => {
      await render([]);
      expect(cards()).toEqual([]);
      expect(await toggles()).toEqual([]);
    });

    it('should render one card per flag, in service order', async () => {
      await render([
        flag({ key: 'payments.pay_rent', enabled: true }),
        flag({ key: 'maintenance.requests', enabled: false, updatedAt: '2026-02-02T00:00:00.000Z' }),
      ]);

      expect(cards()).toEqual([
        { key: 'payments.pay_rent', updated: 'Updated 2026-01-01T00:00:00.000Z', label: 'Enabled' },
        {
          key: 'maintenance.requests',
          updated: 'Updated 2026-02-02T00:00:00.000Z',
          label: 'Disabled',
        },
      ]);
    });

    it('should use outlined cards', async () => {
      await render([flag()]);
      expect(element.querySelector('mat-card')?.getAttribute('appearance')).toBe('outlined');
    });

    it('should reflect each flag\'s enabled state in its toggle', async () => {
      await render([flag({ key: 'a', enabled: true }), flag({ key: 'b', enabled: false })]);
      const [a, b] = await toggles();
      expect(await a.isChecked()).toBe(true);
      expect(await b.isChecked()).toBe(false);
    });

    it('should update when the service pushes a live change', async () => {
      await render([flag({ key: 'a', enabled: true })]);

      flagList.set([flag({ key: 'a', enabled: false, updatedAt: '2026-03-03T00:00:00.000Z' })]);
      await settle();

      expect(cards()).toEqual([
        { key: 'a', updated: 'Updated 2026-03-03T00:00:00.000Z', label: 'Disabled' },
      ]);
      expect(await (await toggles())[0].isChecked()).toBe(false);
    });

    it('should add and remove cards as the list changes', async () => {
      await render([flag({ key: 'a' })]);

      flagList.set([flag({ key: 'a' }), flag({ key: 'b' })]);
      await settle();
      expect(cards().map((c) => c.key)).toEqual(['a', 'b']);

      flagList.set([]);
      await settle();
      expect(cards()).toEqual([]);
    });
  });

  describe('toggling', () => {
    it('should call setFlag with the flag\'s org and key and the new state', async () => {
      await render([flag({ org: 'havenwood', key: 'payments.pay_rent', enabled: true })]);

      await (await toggles())[0].toggle();

      expect(service.setFlag).toHaveBeenCalledTimes(1);
      expect(service.setFlag).toHaveBeenCalledWith('havenwood', 'payments.pay_rent', false);
    });

    it('should enable a disabled flag', async () => {
      await render([flag({ key: 'a', enabled: false })]);

      await (await toggles())[0].toggle();
      await settle();

      expect(service.setFlag).toHaveBeenCalledWith('havenwood', 'a', true);
      expect(cards()[0].label).toBe('Enabled');
      expect(await (await toggles())[0].isChecked()).toBe(true);
    });

    it('should use the flag\'s own org, not the active org', async () => {
      await render([flag({ org: 'palmetto-pearl', key: 'a', enabled: true })], 'havenwood');

      await (await toggles())[0].toggle();

      expect(service.setFlag).toHaveBeenCalledWith('palmetto-pearl', 'a', false);
    });

    it('should only change the toggled flag', async () => {
      await render([flag({ key: 'a', enabled: true }), flag({ key: 'b', enabled: true })]);

      await (await toggles())[1].toggle();
      await settle();

      expect(service.setFlag).toHaveBeenCalledWith('havenwood', 'b', false);
      expect(cards().map((c) => c.label)).toEqual(['Enabled', 'Disabled']);
    });

    it('should keep the label on the old state until the service confirms', async () => {
      let resolve!: (f: FeatureFlag) => void;
      service.setFlag.mockImplementationOnce(
        () => new Promise<FeatureFlag>((r) => (resolve = r)),
      );
      await render([flag({ key: 'a', enabled: true })]);

      await (await toggles())[0].toggle();
      await settle();
      expect(cards()[0].label).toBe('Enabled');

      const updated = flag({ key: 'a', enabled: false });
      applyUpdate(updated);
      resolve(updated);
      await settle();
      expect(cards()[0].label).toBe('Disabled');
    });

    it('should propagate a setFlag rejection from onToggle', async () => {
      service.setFlag.mockRejectedValueOnce(new Error('network down'));
      await render([flag({ key: 'a' })]);
      const component = fixture.componentInstance as unknown as {
        onToggle(f: FeatureFlag, enabled: boolean): Promise<void>;
      };

      await expect(component.onToggle(flag({ key: 'a' }), false)).rejects.toThrow('network down');
    });

    // Likely bug: when setFlag doesn't change the flag (it resolves null, e.g. a
    // GraphQL FORBIDDEN error), the toggle stays flipped because [checked] never
    // changes, so the switch and its "Enabled"/"Disabled" label disagree.
    // Flip to `it` once the toggle is reset on a failed/no-op update.
    it.fails('should revert the toggle when setFlag does not apply the change', async () => {
      service.setFlag.mockResolvedValueOnce(null);
      await render([flag({ key: 'a', enabled: false })]);

      await (await toggles())[0].toggle();
      await settle();

      expect(cards()[0].label).toBe('Disabled');
      expect(await (await toggles())[0].isChecked()).toBe(false);
    });
  });
});
