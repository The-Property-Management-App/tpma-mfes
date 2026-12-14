import { Component, inject, ViewEncapsulation, computed } from '@angular/core';
import {RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import { AuthService } from "@tpma/auth";

const ENTITLEMENTS = ['reservation:read','statements:read','lease:read'];

@Component({
  selector: 'tpma-account-shell', imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './account-shell.html',
  styleUrl: './account-shell.css',
  encapsulation: ViewEncapsulation.None,
})
export class AccountShell {
  protected readonly auth = inject(AuthService);

  numberOfBadges = computed(() => {
    const set = this.auth.entitlements();
    return set.has('*')
      ? ENTITLEMENTS.length
      : ENTITLEMENTS.filter((e) => set.has(e)).length;
  });

}
