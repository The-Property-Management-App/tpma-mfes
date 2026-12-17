import { Component, ViewEncapsulation } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'tpma-booking-shell',
  imports: [RouterOutlet],
  template: '<router-outlet />',
  styleUrl: './tailwind.css',
  encapsulation: ViewEncapsulation.None,
})
export class BookingShell {}
