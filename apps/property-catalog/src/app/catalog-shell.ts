import { Component, ViewEncapsulation } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'tpma-catalog-shell',
  imports: [RouterOutlet],
  template: '<router-outlet />',
  styleUrl: './catalog-shell.css',
  encapsulation: ViewEncapsulation.None,
})
export class CatalogShell {}
