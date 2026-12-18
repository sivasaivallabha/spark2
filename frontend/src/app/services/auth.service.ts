import { Injectable, signal } from '@angular/core';

import {
  createClient,
  SupabaseClient,
  Session,
  User
} from '@supabase/supabase-js';

import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private supabase: SupabaseClient;

  // Store current user and session
  currentUser = signal<User | null>(null);
  currentSession = signal<Session | null>(null);
  authReady = signal(false);

  constructor() {

    // Initialize Supabase client
    this.supabase = createClient(
      environment.supabaseUrl,
      environment.supabaseKey
    );

    // Listen for login, logout and session changes
    this.supabase.auth.onAuthStateChange((event, session) => {

      this.currentSession.set(session);

      this.currentUser.set(session?.user ?? null);

      this.authReady.set(true);

    });
  }

  // Register a new user
  async register(
  email: string,
  password: string,
  fullName: string,
  username: string,
  dateOfBirth: string,
  gender: string,
  city: string
) {

  const { data, error } = await this.supabase.auth.signUp({

    email: email.trim(),
    password: password,

    options: {

      emailRedirectTo: 'http://localhost:4200/login',

      data: {
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        dateOfBirth: dateOfBirth,
        gender: gender,
        city: city.trim()
      }

    }

  });

  if (error) {
    throw error;
  }

  return data;
}

  // Login existing user
  async login(email: string, password: string) {

    const { data, error } =
      await this.supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password
      });

    if (error) {
      throw error;
    }

    return data;
  }

  // Logout current session
  async logout() {

    const { error } = await this.supabase.auth.signOut({
      scope: 'local'
    });

    if (error) {
      throw error;
    }
  }

  // Get current session
  async getSession() {

    const { data, error } =
      await this.supabase.auth.getSession();

    if (error) {
      throw error;
    }

    return data.session;
  }

  // Check login status for frontend display
  isLoggedIn(): boolean {
    return this.currentSession() !== null;
  }

  // Get access token for backend API requests
  async getAccessToken(): Promise<string | null> {

    const session = await this.getSession();

    return session?.access_token ?? null;
  }
}