import { Component, inject, signal } from '@angular/core';

import {
  ReactiveFormsModule,
  FormBuilder,
  Validators
} from '@angular/forms';

import { RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css'
})
export class RegisterComponent {

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);

  loading = signal(false);
  showPassword = signal(false);
  errorMessage = signal('');
  successMessage = signal('');

  // Registration form
  registerForm = this.fb.nonNullable.group({

    fullName: [
      '',
      [
        Validators.required,
        Validators.minLength(3),
        Validators.maxLength(100),
        Validators.pattern(/.*\S.*/)
      ]
    ],

    username: [
      '',
      [
        Validators.required,
        Validators.minLength(4),
        Validators.maxLength(50),
        Validators.pattern(/^[a-zA-Z0-9_]+$/)
      ]
    ],

    email: [
      '',
      [Validators.required, Validators.email]
    ],

    password: [
      '',
      [Validators.required, Validators.minLength(8)]
    ],

    confirmPassword: [
      '',
      [Validators.required]
    ],

    dateOfBirth: [
      '',
      [Validators.required]
    ],

    gender: [
      '',
      [Validators.required]
    ],

    city: [
      '',
      [
        Validators.required,
        Validators.maxLength(100),
        Validators.pattern(/.*\S.*/)
      ]
    ]

  });

  // Show or hide passwords
  togglePassword(): void {
    this.showPassword.update(value => !value);
  }

  // Validate minimum age
  isAdult(dateOfBirth: string): boolean {

    const today = new Date();
    const birthDate = new Date(dateOfBirth + 'T00:00:00');

    if (Number.isNaN(birthDate.getTime())) {
      return false;
    }

    let age = today.getFullYear() - birthDate.getFullYear();

    const monthDifference =
      today.getMonth() - birthDate.getMonth();

    if (
      monthDifference < 0 ||
      (
        monthDifference === 0 &&
        today.getDate() < birthDate.getDate()
      )
    ) {
      age--;
    }

    return age >= 18;
  }

  // Register user
  async onRegister(): Promise<void> {

    if (this.loading()) {
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');

    if (this.registerForm.invalid) {

      this.registerForm.markAllAsTouched();

      this.errorMessage.set(
        'Please complete all fields correctly.'
      );

      return;
    }

    const form = this.registerForm.getRawValue();

    // Password matching
    if (form.password !== form.confirmPassword) {

      this.errorMessage.set(
        'Passwords do not match.'
      );

      return;
    }

    // Age validation
    if (!this.isAdult(form.dateOfBirth)) {

      this.errorMessage.set(
        'You must be at least 18 years old to register.'
      );

      return;
    }

    this.loading.set(true);

    try {

      const result = await this.authService.register(
        form.email,
        form.password,
        form.fullName,
        form.username,
        form.dateOfBirth,
        form.gender,
        form.city
      );

      if (result.session) {

        this.successMessage.set(
          'Registration completed. You are signed in.'
        );

      } else {

        this.successMessage.set(
          'Please check your email for a verification link. ' +
          'If you already have an account, sign in instead.'
        );

      }

      this.registerForm.reset();

    } catch (error: unknown) {

      this.errorMessage.set(
        error instanceof Error
          ? error.message
          : 'Registration failed. Please try again.'
      );

    } finally {

      this.loading.set(false);

    }
  }
}