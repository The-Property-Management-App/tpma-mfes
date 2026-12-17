import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';

@Component({
  imports: [RouterModule],
  selector: 'tpma-root',
  templateUrl: './app.html',
})
export class App {
  protected title = 'short-term-booking';
}
