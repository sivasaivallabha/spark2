import {
  Component,
  OnInit,
  inject,
  signal
} from '@angular/core';

import { CommonModule } from '@angular/common';

import {
  Router,
  RouterLink
} from '@angular/router';

import { HttpErrorResponse }
  from '@angular/common/http';

import {
  SwipeService,
  UserMatch
} from '../../services/swipe.service';

@Component({
  selector: 'app-matches',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink
  ],
  templateUrl: './matches.component.html',
  styleUrl: './matches.component.css'
})
export class MatchesComponent implements OnInit {

  private swipeService = inject(SwipeService);

  private router = inject(Router);

  matches = signal<UserMatch[]>([]);

  loading = signal(false);

  errorMessage = signal('');

  selectedMatchId = signal<string | null>(null);

  async ngOnInit(): Promise<void> {

    await this.loadMatches();

  }

  // Retrieve matched profiles

  async loadMatches(): Promise<void> {

    if (this.loading()) {
      return;
    }

    this.loading.set(true);

    this.errorMessage.set('');

    this.selectedMatchId.set(null);

    try {

      const response =
        await this.swipeService.getMyMatches();

      if (response.success) {

        this.matches.set(response.matches);

      } else {

        this.errorMessage.set(
          response.message ||
          'Unable to retrieve matches.'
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
          'Unable to load your matches.'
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

  // Expand or collapse matched profile

  toggleProfile(matchId: string): void {

    if (this.selectedMatchId() === matchId) {

      this.selectedMatchId.set(null);

    } else {

      this.selectedMatchId.set(matchId);

    }

  }

  // Handle unavailable profile photographs

  handleImageError(matchId: string): void {

    this.matches.update(matches =>

      matches.map(match => {

        if (match.matchId !== matchId) {
          return match;
        }

        return {

          ...match,

          profile: {
            ...match.profile,
            profileImage: null
          }

        };

      })

    );

  }

}