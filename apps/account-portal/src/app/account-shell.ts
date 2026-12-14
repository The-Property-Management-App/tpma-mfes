import { Component, ViewEncapsulation } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'tpma-account-shell',
  imports: [RouterOutlet],
  template: '<router-outlet />',
  styleUrl: './account-shell.css',
  encapsulation: ViewEncapsulation.None,
})
export class AccountShell {}
