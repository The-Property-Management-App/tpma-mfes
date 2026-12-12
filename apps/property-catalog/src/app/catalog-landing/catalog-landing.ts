import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrgThemeService, TpmaBadge, TpmaButton, TpmaCard } from '@tpma/ui';

@Component({
  selector: 'tpma-catalog-landing',
  imports: [RouterLink, TpmaCard, TpmaBadge, TpmaButton],
  templateUrl: './catalog-landing.html',
})
export class CatalogLanding implements OnInit {
  private readonly theme = inject(OrgThemeService);

  ngOnInit(): void {
    this.theme.setOrg(null);
  }
}
