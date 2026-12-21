import {
  Component,
  OnInit,
  inject,
  signal
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import { AuthService }
  from '../../services/auth.service';

import {
  ProfileService,
  UpdateProfile
} from '../../services/profile.service';


@Component({
  selector: 'app-edit-profile',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './edit-profile.component.html',
  styleUrl: './edit-profile.component.css'
})
export class EditProfileComponent implements OnInit {

  private profileService = inject(ProfileService);

  private authService = inject(AuthService);

  private router = inject(Router);


  // Page status

  loading = signal(true);

  saving = signal(false);

  errorMessage = signal('');

  successMessage = signal('');


  // User details

  username = '';

  profileImage: string | null = null;
  // Image upload variables

selectedFile: File | null = null;

imagePreview: string | null = null;

uploading = signal(false);

removing = signal(false);

photoError = signal('');

photoSuccess = signal('');

  profileLoaded = false;


  // Editable profile details

  profile: UpdateProfile = {

    fullName: '',
    city: '',
    bio: '',
    occupation: '',
    education: '',

    interests: [],

    lookingFor: '',
    interestedIn: '',

    minAge: 18,
    maxAge: 60

  };


  // Available interests

  availableInterests: string[] = [

    'Music',
    'Travel',
    'Movies',
    'Cricket',
    'Fitness',
    'Photography',
    'Cooking',
    'Reading',
    'Gaming',
    'Dancing',
    'Technology',
    'Art',
    'Fashion',
    'Football',
    'Pets',
    'Nature',
    'Shopping',
    'Food',
    'Yoga',
    'Adventure'

  ];


  // Relationship options

  relationshipOptions: string[] = [

    'Friendship',
    'Dating',
    'Serious Relationship',
    'Not Sure Yet'

  ];


  // Gender preferences

  genderPreferences: string[] = [

    'Male',
    'Female',
    'Everyone'

  ];


  // Load profile when page opens

  async ngOnInit(): Promise<void> {

    await this.loadProfile();

  }


  // Retrieve existing profile from backend

  async loadProfile(): Promise<void> {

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
        await this.profileService.getMyProfile();

      const user = response.profile;

      if (!user) {

        this.errorMessage.set('Profile not found');

        return;

      }

      this.username = user.username;

      this.profileImage = user.profileImage;

      this.profile = {

        fullName: user.fullName,

        city: user.city ?? '',

        bio: user.bio ?? '',

        occupation: user.occupation ?? '',

        education: user.education ?? '',

        interests: [...(user.interests ?? [])],

        lookingFor: user.lookingFor ?? '',

        interestedIn: user.interestedIn ?? '',

        minAge: user.minAge ?? 18,

        maxAge: user.maxAge ?? 60

      };

      // Preserve previously saved interests

      this.availableInterests = [
        ...new Set([
          ...this.availableInterests,
          ...this.profile.interests
        ])
      ];

      this.profileLoaded = true;

    } catch (error: unknown) {

      if (
        error instanceof HttpErrorResponse &&
        error.status === 401
      ) {

        await this.router.navigate(['/login']);

        return;

      }

      this.errorMessage.set(
        'Unable to load profile. Please try again.'
      );

    } finally {

      this.loading.set(false);

    }

  }


  // Select or remove an interest

  toggleInterest(interest: string): void {

    this.errorMessage.set('');

    const index =
      this.profile.interests.indexOf(interest);

    if (index !== -1) {

      this.profile.interests.splice(index, 1);

      return;

    }

    if (this.profile.interests.length >= 10) {

      this.errorMessage.set(
        'You can select a maximum of 10 interests.'
      );

      return;

    }

    this.profile.interests.push(interest);

  }


  // Check whether an interest is selected

  isSelected(interest: string): boolean {

    return this.profile.interests.includes(interest);

  }


  // Calculate profile completion percentage

  get profileCompletion(): number {

    const fields = [

      this.profile.fullName.trim().length >= 3,

      Boolean(this.profile.city.trim()),

      Boolean(this.profile.bio.trim()),

      Boolean(this.profileImage),

      this.profile.interests.length > 0,

      Boolean(this.profile.lookingFor),

      Boolean(this.profile.interestedIn)

    ];

    const completed =
      fields.filter(Boolean).length;

    return Math.round(
      (completed / fields.length) * 100
    );

  }


  // Save updated profile

  async saveProfile(): Promise<void> {

   if (
  this.saving() ||
  this.uploading() ||
  this.removing() ||
  !this.profileLoaded
) {
  return;
}

if (this.selectedFile) {

  this.errorMessage.set(
    'Please upload or cancel your selected photo first.'
  );

  return;

}

    this.errorMessage.set('');

    this.successMessage.set('');


    // Validate full name

    if (this.profile.fullName.trim().length < 3) {

      this.errorMessage.set(
        'Full name must contain at least 3 characters.'
      );

      return;

    }


    // Validate city

    if (!this.profile.city.trim()) {

      this.errorMessage.set('Please enter your city.');

      return;

    }


    // Validate age preferences

    if (
      !Number.isInteger(this.profile.minAge) ||
      !Number.isInteger(this.profile.maxAge) ||
      this.profile.minAge < 18 ||
      this.profile.maxAge > 100 ||
      this.profile.minAge > this.profile.maxAge
    ) {

      this.errorMessage.set(
        'Enter a valid age range between 18 and 100.'
      );

      return;

    }


    this.saving.set(true);

    try {

      const data: Partial<UpdateProfile> = {

        ...this.profile,

        fullName: this.profile.fullName.trim(),

        city: this.profile.city.trim(),

        bio: this.profile.bio.trim(),

        occupation: this.profile.occupation.trim(),

        education: this.profile.education.trim()

      };


      // Skip preferences that have not been selected

      if (!data.lookingFor) {
        delete data.lookingFor;
      }

      if (!data.interestedIn) {
        delete data.interestedIn;
      }


      const response =
        await this.profileService.updateMyProfile(data);

      if (response.success) {

        this.successMessage.set(
          'Profile updated successfully!'
        );

        await this.router.navigate(['/home']);

      }

    } catch (error: unknown) {

      if (error instanceof HttpErrorResponse) {

        if (error.status === 401) {

          await this.router.navigate(['/login']);

          return;

        }

        const message = error.error?.message;

        this.errorMessage.set(

          Array.isArray(message)

            ? message.join(' ')

            : message ?? 'Unable to update profile.'

        );

      } else {

        this.errorMessage.set(
          'Something went wrong. Please try again.'
        );

      }

    } finally {

      this.saving.set(false);

    }

  }


  // Return to dashboard without saving

  cancel(): void {

    if (!this.saving()) {

      this.router.navigate(['/home']);

    }

  }

  // Select and preview profile picture

onImageSelected(event: Event): void {

  this.photoError.set('');

  this.photoSuccess.set('');

  const input = event.target as HTMLInputElement;

  const file = input.files?.[0];

  if (!file) {
    return;
  }

  input.value = '';

  const allowedTypes = [

    'image/jpeg',

    'image/png',

    'image/webp'

  ];

  if (!allowedTypes.includes(file.type)) {

    this.photoError.set(
      'Please select a JPG, PNG or WebP image.'
    );

    return;

  }

  if (file.size > 5 * 1024 * 1024) {

    this.photoError.set(
      'Image size must not exceed 5 MB.'
    );

    return;

  }

  this.cancelImageSelection();

  this.selectedFile = file;

  this.imagePreview = URL.createObjectURL(file);

}
// Upload selected profile picture

async uploadPhoto(): Promise<void> {

  if (
    !this.selectedFile ||
    this.uploading() ||
    this.removing() ||
    this.saving()
  ) {
    return;
  }

  this.uploading.set(true);

  this.photoError.set('');

  this.photoSuccess.set('');

  try {

    const response =
      await this.profileService.uploadProfilePhoto(
        this.selectedFile
      );

    if (response.success) {

      this.profileImage = response.profileImage;

      this.cancelImageSelection();

      this.photoSuccess.set(
        'Profile picture uploaded successfully!'
      );

    }

  } catch (error: unknown) {

    if (error instanceof HttpErrorResponse) {

      if (error.status === 401) {

        await this.router.navigate(['/login']);

        return;

      }

      this.photoError.set(

        error.error?.message ??
        'Unable to upload profile picture.'

      );

    } else {

      this.photoError.set(
        'Something went wrong. Please try again.'
      );

    }

  } finally {

    this.uploading.set(false);

  }

}
// Remove existing profile picture

async removePhoto(): Promise<void> {

  if (
    !this.profileImage ||
    this.uploading() ||
    this.removing() ||
    this.saving()
  ) {
    return;
  }

  const confirmed = window.confirm(
    'Are you sure you want to remove your profile picture?'
  );

  if (!confirmed) {
    return;
  }

  this.removing.set(true);

  this.photoError.set('');

  this.photoSuccess.set('');

  try {

    const response =
      await this.profileService.removeProfilePhoto();

    if (response.success) {

      this.profileImage = null;

      this.cancelImageSelection();

      this.photoSuccess.set(
        'Profile picture removed successfully.'
      );

    }

  } catch (error: unknown) {

    if (error instanceof HttpErrorResponse) {

      if (error.status === 401) {

        await this.router.navigate(['/login']);

        return;

      }

      this.photoError.set(

        error.error?.message ??
        'Unable to remove profile picture.'

      );

    } else {

      this.photoError.set(
        'Unable to remove profile picture.'
      );

    }

  } finally {

    this.removing.set(false);

  }

}
// Cancel selected image and clear preview

cancelImageSelection(): void {

  if (this.imagePreview) {

    URL.revokeObjectURL(this.imagePreview);

  }

  this.selectedFile = null;

  this.imagePreview = null;

}


// Release temporary image when leaving the page

ngOnDestroy(): void {

  this.cancelImageSelection();

}

}