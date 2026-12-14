import { Component, inject, ViewEncapsulation } from '@angular/core';
import {RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import { AuthService } from "@tpma/auth";

@Component({
  selector: 'tpma-account-shell', imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
              @if (auth.hasEntitlement('lease:read')) {
                <a routerLink="/account/lease" routerLinkActive="font-semibold">Lease</a>
              }
              @if (auth.hasEntitlement('reservation:read')) {
                <a routerLink="/account/stays" routerLinkActive="font-semibold">My Stays</a>
              }
              @if (auth.hasEntitlement('statement:read')) {
                <a routerLink="/account/statements" routerLinkActive="font-semibold">Statements</a>
              }
              <router-outlet />
  `,
  styleUrl: './account-shell.css',
  encapsulation: ViewEncapsulation.None,
})
export class AccountShell {
  protected readonly auth = inject(AuthService);

}
