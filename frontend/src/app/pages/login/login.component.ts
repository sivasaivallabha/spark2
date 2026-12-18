import { Component, inject, signal } from '@angular/core';

import {
  ReactiveFormsModule,
  FormBuilder,
  Validators
} from '@angular/forms';

import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent {

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);

  // Loading and error states
  loading = signal(false);
  errorMessage = signal('');
  showPassword = signal(false);

  // Login form
  loginForm = this.fb.nonNullable.group({

    email: [
      '',
      [Validators.required, Validators.email]
    ],

    password: [
      '',
      [Validators.required]
    ]

  });

  // Show or hide password
  togglePassword(): void {
    this.showPassword.update(value => !value);
  }

  // Login functionality
  async onLogin(): Promise<void> {

    if (this.loading()) {
      return;
    }

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set('');

    const { email, password } = this.loginForm.getRawValue();

    try {

      await this.authService.login(email, password);

      await this.router.navigate(['/home']);

    } catch (error: unknown) {

      const message =
        error instanceof Error ? error.message : '';

      if (message.includes('Email not confirmed')) {

        this.errorMessage.set(
          'Please verify your email before logging in.'
        );

      } else if (message.includes('Invalid login credentials')) {

        this.errorMessage.set(
          'Invalid email or password.'
        );

      } else {

        this.errorMessage.set(
          'Unable to login. Please try again.'
        );

      }

    } finally {

      this.loading.set(false);

    }
  }
}