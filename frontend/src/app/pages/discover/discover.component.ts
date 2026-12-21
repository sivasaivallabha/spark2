import {
  Component,
  OnInit,
  inject,
  signal,
  computed
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import {
  DiscoverProfile,
  ProfileService
} from '../../services/profile.service';

@Component({
  selector: 'app-discover',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './discover.component.html',
  styleUrl: './discover.component.css'
})
export class DiscoverComponent implements OnInit {

  private profileService = inject(ProfileService);

  private router = inject(Router);

  profiles = signal<DiscoverProfile[]>([]);

  currentIndex = signal(0);

  loading = signal(true);

  errorMessage = signal('');

  showDetails = signal(false);

  // Currently displayed profile
  currentProfile = computed(() => {

    return this.profiles()[this.currentIndex()] ?? null;

  });

  // Number of remaining profiles
  remainingProfiles = computed(() => {

    return Math.max(
      this.profiles().length - this.currentIndex(),
      0
    );

  });

  async ngOnInit(): Promise<void> {

    await this.loadProfiles();

  }

  // Retrieve matching profiles from backend
  async loadProfiles(): Promise<void> {

    this.loading.set(true);
    this.errorMessage.set('');
    this.currentIndex.set(0);
    this.showDetails.set(false);
    this.profiles.set([]);

    try {

      const response =
        await this.profileService.discoverProfiles();

      if (response.success) {

        this.profiles.set(response.profiles);

      } else {

        this.errorMessage.set(
          response.message || 'Unable to load profiles.'
        );

      }

    } catch (error: unknown) {

      if (error instanceof HttpErrorResponse) {

        if (error.status === 401) {

          await this.router.navigate(['/login']);

          return;

        }

        this.errorMessage.set(
          error.error?.message ||
          'Unable to discover profiles.'
        );

      } else {

        this.errorMessage.set(
          'Something went wrong. Please try again.'
        );

      }

    } finally {

      this.loading.set(false);

    }

  }

  // Skip the current profile
  skipProfile(): void {

    if (!this.currentProfile()) {
      return;
    }

    this.currentIndex.update(index => index + 1);

    this.showDetails.set(false);

  }

  // Display previous profile
  previousProfile(): void {

    if (this.currentIndex() > 0) {

      this.currentIndex.update(index => index - 1);

      this.showDetails.set(false);

    }

  }

  // Expand or collapse profile details
  toggleDetails(): void {

    this.showDetails.update(value => !value);

  }

  // Navigate to home page
  async goHome(): Promise<void> {

    await this.router.navigate(['/home']);

  }

}