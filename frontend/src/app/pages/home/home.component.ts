import {
  Component,
  OnInit,
  inject,
  signal
} from '@angular/core';

import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';

import { AuthService } from '../../services/auth.service';

import {
  Profile,
  ProfileService
} from '../../services/profile.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit {

  private authService = inject(AuthService);

  private profileService = inject(ProfileService);

  private router = inject(Router);

  profile = signal<Profile | null>(null);

  loading = signal(true);

  errorMessage = signal('');

  email = signal('');

  async ngOnInit(): Promise<void> {
    await this.loadProfile();
  }

  // Load the authenticated user's profile
  async loadProfile(): Promise<void> {

    this.loading.set(true);
    this.errorMessage.set('');

    try {

      const session = await this.authService.getSession();

      if (!session) {
        await this.router.navigate(['/login']);
        return;
      }

      this.email.set(session.user.email ?? '');

      const response =
        await this.profileService.syncProfile();

      this.profile.set(response.profile);

    } catch (error: unknown) {

      if (error instanceof HttpErrorResponse) {

        if (error.status === 401) {

          await this.router.navigate(['/login']);
          return;

        }

        if (error.status === 400 || error.status === 409) {

          this.errorMessage.set(
            error.error?.message ?? 'Invalid profile details'
          );

        } else {

          this.errorMessage.set(
            'Unable to load your profile. Check the backend.'
          );

        }

      } else {

        this.errorMessage.set(
          'Unable to retrieve your session.'
        );

      }

    } finally {

      this.loading.set(false);

    }
  }


  // Navigate to Edit Profile page

  editProfile(): void {

    this.router.navigate(['/edit-profile']);

  }
  // Logout user
  async logout(): Promise<void> {

    try {

      await this.authService.logout();

      this.profile.set(null);

      await this.router.navigate(['/login'], {
        replaceUrl: true
      });

    } catch {

      this.errorMessage.set('Unable to log out.');

    }
  }
  // Navigate to discovery page

openDiscover(): void {

  this.router.navigate(['/discover']);

}
}