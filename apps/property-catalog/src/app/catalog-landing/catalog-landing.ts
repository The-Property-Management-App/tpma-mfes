import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrgThemeService, TpmaBadge, TpmaButton, TpmaImageCard } from '@tpma/ui';

@Component({
  selector: 'tpma-catalog-landing',
  imports: [RouterLink, TpmaImageCard, TpmaBadge, TpmaButton],
  templateUrl: './catalog-landing.html',
})
export class CatalogLanding implements OnInit {
  private readonly theme = inject(OrgThemeService);
  protected readonly images = {
    havenwood: 'http://localhost:3000/images/havenwood/panoramic-01.webp',
    palmettoPearl: 'http://localhost:3000/images/palmetto-pearl/panoramic-01.webp',
  };

  ngOnInit(): void {
    this.theme.setOrg(null);
  }
}
