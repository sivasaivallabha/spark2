import {
  Component,
  OnInit,
  inject,
  signal,
  computed
} from '@angular/core';

import { CommonModule } from '@angular/common';

import {
  Router,
  RouterLink
} from '@angular/router';

import { HttpErrorResponse }
  from '@angular/common/http';

import { AuthService }
  from '../../services/auth.service';

import {
  Profile,
  ProfileService
} from '../../services/profile.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent implements OnInit {

  private authService = inject(AuthService);

  private profileService = inject(ProfileService);

  private router = inject(Router);

  profile = signal<Profile | null>(null);

  loading = signal(true);

  errorMessage = signal('');

  // Retrieve the first name

  firstName = computed(() => {

    const name = this.profile()?.fullName;

    return name?.trim().split(' ')[0] || 'there';

  });

  // Greeting based on local time

  get greeting(): string {

    const hour = new Date().getHours();

    if (hour < 12) {
      return 'Good morning';
    }

    if (hour < 17) {
      return 'Good afternoon';
    }

    return 'Good evening';

  }

  // Calculate profile completion percentage

  profileProgress = computed(() => {

    const user = this.profile();

    if (!user) {
      return 0;
    }

    const fields = [
      user.fullName,
      user.bio,
      user.city,
      user.profileImage,
      user.occupation,
      user.education,
      user.lookingFor,
      user.interestedIn,
      user.interests?.length
    ];

    const completed = fields.filter(
      field => Boolean(field)
    ).length;

    return Math.round(
      (completed / fields.length) * 100
    );

  });

  async ngOnInit(): Promise<void> {

    await this.loadDashboard();

  }

  // Load authenticated user details

  async loadDashboard(): Promise<void> {

    this.loading.set(true);

    this.errorMessage.set('');

    try {

      const session =
        await this.authService.getSession();

      if (!session) {

        await this.router.navigate(['/login']);

        return;

      }

      const response =
        await this.profileService.syncProfile();

      this.profile.set(response.profile);

    } catch (error: unknown) {

      if (
        error instanceof HttpErrorResponse &&
        error.status === 401
      ) {

        await this.router.navigate(['/login']);

        return;

      }

      this.errorMessage.set(
        'Unable to load your dashboard. Please try again.'
      );

    } finally {

      this.loading.set(false);

    }

  }

}