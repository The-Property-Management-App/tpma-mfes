import { Component, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { FeatureFlag, FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService } from '@tpma/ui';

@Component({
  selector: 'tpma-flags',
  imports: [MatCardModule, MatSlideToggleModule, MatChipsModule],
  templateUrl: './flags.html',
})
export class Flags {
  protected readonly flags = inject(FeatureFlagsService);
  private readonly theme = inject(OrgThemeService);

  protected readonly activeOrg = this.theme.activeOrg;

  protected async onToggle(flag: FeatureFlag, enabled: boolean): Promise<void> {
    await this.flags.setFlag(flag.org, flag.key, enabled);
  }
}
