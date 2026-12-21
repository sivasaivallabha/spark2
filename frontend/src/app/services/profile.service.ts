import { Injectable, inject } from '@angular/core';

import {
  HttpClient,
  HttpHeaders
} from '@angular/common/http';

import { firstValueFrom } from 'rxjs';

import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';


// Complete user profile returned by backend

export interface Profile {

  id: string;
  fullName: string;
  username: string;
  dateOfBirth: string;
  gender: string;

  city: string | null;
  bio: string | null;
  profileImage: string | null;

  occupation: string | null;
  education: string | null;

  interests: string[];

  lookingFor: string | null;
  interestedIn: string | null;

  minAge: number;
  maxAge: number;

  profileCompleted: boolean;
  isActive: boolean;

  createdAt: string;
  updatedAt: string;
}


// Fields that the user can edit

export interface UpdateProfile {

  fullName: string;
  city: string;
  bio: string;

  occupation: string;
  education: string;

  interests: string[];

  lookingFor: string;
  interestedIn: string;

  minAge: number;
  maxAge: number;
}


// Backend response structure

interface ProfileResponse {

  success: boolean;
  message?: string;
  profile: Profile;

}
export interface DiscoverProfile {

  id: string;
  fullName: string;
  username: string;
  age: number;
  gender: string;
  city: string | null;
  bio: string | null;
  occupation: string | null;
  education: string | null;
  interests: string[];
  commonInterests: string[];
  lookingFor: string | null;
  profileImage: string | null;

}

export interface DiscoverResponse {

  success: boolean;
  message: string;
  totalProfiles: number;
  profiles: DiscoverProfile[];

}


@Injectable({
  providedIn: 'root'
})
export class ProfileService {

  private http = inject(HttpClient);

  private authService = inject(AuthService);


  // Use local backend during Angular development.
  // Mobile builds continue using the Render backend.

  private apiUrl = (
    typeof window !== 'undefined' &&
    window.location.origin === 'http://localhost:4200'
      ? 'http://localhost:3000'
      : environment.apiUrl
  ) + '/profiles';


  // Prepare authorization headers

  private async getHeaders(): Promise<HttpHeaders> {

    const token =
      await this.authService.getAccessToken();

    if (!token) {
      throw new Error('Authentication required');
    }

    return new HttpHeaders({
      Authorization: `Bearer ${token}`
    });
  }


  // Create or retrieve user profile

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


  // Get logged-in user's profile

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


  // Update logged-in user's profile

  async updateMyProfile(
    data: Partial<UpdateProfile>
  ): Promise<ProfileResponse> {

    const headers = await this.getHeaders();

    return firstValueFrom(
      this.http.patch<ProfileResponse>(
        `${this.apiUrl}/me`,
        data,
        { headers }
      )
    );
  }

// Upload or replace profile picture

async uploadProfilePhoto(file: File) {

  const headers = await this.getHeaders();

  const formData = new FormData();

  formData.append('photo', file);

  return firstValueFrom(

    this.http.post<{

      success: boolean;
      message: string;
      profileImage: string;

    }>(

      `${this.apiUrl}/upload-photo`,

      formData,

      { headers }

    )

  );

}


// Remove profile picture

async removeProfilePhoto() {

  const headers = await this.getHeaders();

  return firstValueFrom(

    this.http.delete<{

      success: boolean;
      message: string;
      profileImage: null;

    }>(

      `${this.apiUrl}/remove-photo`,

      { headers }

    )

  );

}
// Retrieve matching dating profiles
async discoverProfiles(): Promise<DiscoverResponse> {

  const headers = await this.getHeaders();

  return firstValueFrom(
    this.http.get<DiscoverResponse>(
      `${this.apiUrl}/discover`,
      { headers }
    )
  );

}
}