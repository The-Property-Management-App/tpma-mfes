import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrgThemeService, TpmaBadge, TpmaButton, TpmaImageCard } from '@tpma/ui';
import { TPMA_API_CONFIG } from '@tpma/api-client';

@Component({
  selector: 'tpma-catalog-landing',
  imports: [RouterLink, TpmaImageCard, TpmaBadge, TpmaButton],
  templateUrl: './catalog-landing.html',
})
export class CatalogLanding implements OnInit {
  private readonly theme = inject(OrgThemeService);
  private readonly imageBaseUrl = inject(TPMA_API_CONFIG).imageBaseUrl;

  protected readonly images = {
    havenwood: this.imageBaseUrl + '/havenwood/panoramic-01.webp',
    palmettoPearl: this.imageBaseUrl + '/palmetto-pearl/panoramic-01.webp',
  };

  ngOnInit(): void {
    this.theme.setOrg(null);
  }
}
