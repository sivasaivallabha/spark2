import { Injectable, inject } from '@angular/core';

import {
  HttpClient,
  HttpHeaders
} from '@angular/common/http';

import { firstValueFrom } from 'rxjs';

import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

export interface Profile {
  id: string;
  fullName: string;
  username: string;
  dateOfBirth: string;
  gender: string;
  city: string | null;
  bio: string | null;
  profileImage: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ProfileResponse {
  success: boolean;
  message?: string;
  profile: Profile;
}

@Injectable({
  providedIn: 'root'
})
export class ProfileService {

  private http = inject(HttpClient);

  private authService = inject(AuthService);

  private apiUrl = `${environment.apiUrl}/profiles`;

  // Prepare authorization headers
  private async getHeaders(): Promise<HttpHeaders> {

    const token = await this.authService.getAccessToken();

    if (!token) {
      throw new Error('Authentication required');
    }

    return new HttpHeaders({
      Authorization: `Bearer ${token}`
    });
  }

  // Create or retrieve the authenticated user's profile
  async syncProfile(): Promise<ProfileResponse> {

    const headers = await this.getHeaders();

    return firstValueFrom(
      this.http.post<ProfileResponse>(
        `${this.apiUrl}/sync`,
        {},
        { headers }
      )
    );
  }

  // Retrieve the logged-in user's profile
  async getMyProfile() {

    const headers = await this.getHeaders();

    return firstValueFrom(
      this.http.get<{
        success: boolean;
        profile: Profile | null;
      }>(
        `${this.apiUrl}/me`,
        { headers }
      )
    );
  }
}