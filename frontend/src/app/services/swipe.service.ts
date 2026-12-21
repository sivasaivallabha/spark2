import { Injectable, inject } from '@angular/core';

import {
  HttpClient,
  HttpHeaders
} from '@angular/common/http';

import { firstValueFrom } from 'rxjs';

import { AuthService } from './auth.service';

import { environment }
  from '../../environments/environment';

// Like and Pass API response

export interface SwipeResponse {

  success: boolean;

  message: string;

  action: 'LIKE' | 'PASS';

  isMatch: boolean;

  matchId: string | null;

}

// Matched user details

export interface MatchedProfile {

  id: string;

  fullName: string;

  username: string;

  age: number;

  gender: string;

  city: string | null;

  bio: string | null;

  occupation: string | null;

  education: string | null;

  lookingFor: string | null;

  interests: string[];

  commonInterests: string[];

  profileImage: string | null;

}

// Individual match

export interface UserMatch {

  matchId: string;

  matchedAt: string;

  profile: MatchedProfile;

}

// Matches API response

export interface MatchesResponse {

  success: boolean;

  message: string;

  totalMatches: number;

  matches: UserMatch[];

}

@Injectable({
  providedIn: 'root'
})
export class SwipeService {

  private http = inject(HttpClient);

  private authService = inject(AuthService);

  private apiUrl = `${environment.apiUrl}/swipes`;

  // Prepare authentication headers

  private async getHeaders(): Promise<HttpHeaders> {

    const token =
      await this.authService.getAccessToken();

    if (!token) {

      throw new Error(
        'Authentication required'
      );

    }

    return new HttpHeaders({

      Authorization: `Bearer ${token}`

    });

  }

  // Like a profile

  async likeProfile(
    receiverId: string
  ): Promise<SwipeResponse> {

    const headers = await this.getHeaders();

    return firstValueFrom(

      this.http.post<SwipeResponse>(

        `${this.apiUrl}/like`,

        {
          receiverId
        },

        {
          headers
        }

      )

    );

  }

  // Pass a profile

  async passProfile(
    receiverId: string
  ): Promise<SwipeResponse> {

    const headers = await this.getHeaders();

    return firstValueFrom(

      this.http.post<SwipeResponse>(

        `${this.apiUrl}/pass`,

        {
          receiverId
        },

        {
          headers
        }

      )

    );

  }

  // Retrieve mutual matches

  async getMyMatches(): Promise<MatchesResponse> {

    const headers = await this.getHeaders();

    return firstValueFrom(

      this.http.get<MatchesResponse>(

        `${this.apiUrl}/matches`,

        {
          headers
        }

      )

    );

  }

}