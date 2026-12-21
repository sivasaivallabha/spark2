import {
  Component,
  inject
} from '@angular/core';

import {
  Router,
  RouterOutlet
} from '@angular/router';

import { BottomNavComponent }
  from './components/bottom-nav/bottom-nav.component';

@Component({
  selector: 'app-root',
  standalone: true,

  imports: [
    RouterOutlet,
    BottomNavComponent
  ],

  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {

  private router = inject(Router);

  // Show navigation only on application pages

  get showBottomNav(): boolean {

    const currentPath =
      this.router.url.split(/[?#]/)[0];

    const allowedPages = [
      '/home',
      '/discover',
      '/matches',
      '/chats',
      '/profile',
      '/settings'
    ];

    return allowedPages.includes(currentPath);

  }

}