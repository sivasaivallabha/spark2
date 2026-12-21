import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
  ElementRef,
  ViewChild
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import {
  DiscoverProfile,
  ProfileService
} from '../../services/profile.service';

import {
  SwipeService
} from '../../services/swipe.service';

@Component({
  selector: 'app-discover',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './discover.component.html',
  styleUrl: './discover.component.css'
})
export class DiscoverComponent implements OnInit {

  private profileService = inject(ProfileService);

  private swipeService = inject(SwipeService);

  private router = inject(Router);

  @ViewChild('matchDialog')
  matchDialog!: ElementRef<HTMLDialogElement>;

  profiles = signal<DiscoverProfile[]>([]);

  currentIndex = signal(0);

  loading = signal(false);

  errorMessage = signal('');

  showDetails = signal(false);

  processing = signal(false);

  actionMessage = signal('');

  swipeError = signal('');

  matchedProfile = signal<DiscoverProfile | null>(null);

  // Currently displayed profile

  currentProfile = computed(() => {

    return this.profiles()[this.currentIndex()] ?? null;

  });

  // Remaining profiles

  remainingProfiles = computed(() => {

    return Math.max(
      this.profiles().length - this.currentIndex(),
      0
    );

  });

  async ngOnInit(): Promise<void> {

    await this.loadProfiles();

  }

  // Retrieve available profiles

  async loadProfiles(): Promise<void> {

    if (this.loading() || this.processing()) {
      return;
    }

    this.loading.set(true);
    this.errorMessage.set('');
    this.actionMessage.set('');
    this.swipeError.set('');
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

  // Like current profile

  async likeProfile(): Promise<void> {

    await this.processSwipe('LIKE');

  }

  // Pass current profile

  async skipProfile(): Promise<void> {

    await this.processSwipe('PASS');

  }

  // Process Like and Pass actions

  private async processSwipe(
    action: 'LIKE' | 'PASS'
  ): Promise<void> {

    const user = this.currentProfile();

    if (
      !user ||
      this.processing() ||
      this.loading() ||
      this.matchedProfile()
    ) {
      return;
    }

    this.processing.set(true);
    this.actionMessage.set('');
    this.swipeError.set('');

    try {

      const response = action === 'LIKE'

        ? await this.swipeService.likeProfile(
            user.id
          )

        : await this.swipeService.passProfile(
            user.id
          );

      if (!response.success) {

        this.swipeError.set(
          response.message || 'Unable to save your action.'
        );

        return;

      }

      // Advance only after a successful API response

      this.nextProfile();

      // Mutual match detected

      if (response.isMatch) {

        this.matchedProfile.set(user);

        this.matchDialog.nativeElement.showModal();

        return;

      }

      // Normal Like or Pass

      if (action === 'LIKE') {

        this.actionMessage.set(
          `You liked ${user.fullName} ♥`
        );

      } else {

        this.actionMessage.set(
          'Profile passed'
        );

      }

    } catch (error: unknown) {

      if (error instanceof HttpErrorResponse) {

        if (error.status === 401) {

          await this.router.navigate(['/login']);

          return;

        }

        // Profile already swiped or unavailable

        if (
          error.status === 409 ||
          error.status === 404
        ) {

          this.nextProfile();

          this.actionMessage.set(
            'This profile is no longer available.'
          );

          return;

        }

        this.swipeError.set(
          error.error?.message ||
          'Unable to save your action. Please try again.'
        );

      } else {

        this.swipeError.set(
          'Something went wrong. Please try again.'
        );

      }

    } finally {

      this.processing.set(false);

    }

  }

  // Move to next profile

  private nextProfile(): void {

    this.currentIndex.update(
      index => index + 1
    );

    this.showDetails.set(false);

  }

  // Close match popup

  closeMatchPopup(): void {

    this.matchDialog.nativeElement.close();

    this.matchedProfile.set(null);

  }

  // Handle native dialog closing

  onDialogClosed(): void {

    this.matchedProfile.set(null);

  }

  // Navigate to Matches page

  async goToMatches(): Promise<void> {

    this.closeMatchPopup();

    await this.router.navigate(['/matches']);

  }

  // Expand profile details

  toggleDetails(): void {

    this.showDetails.update(
      value => !value
    );

  }

  // Navigate to dashboard

  async goHome(): Promise<void> {

    await this.router.navigate(['/home']);

  }

}