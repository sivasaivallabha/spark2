import 'dotenv/config';
import multer from 'multer';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  NotFoundException,
  InternalServerErrorException
} from '@nestjs/common';

import {
  createClient,
  SupabaseClient
} from '@supabase/supabase-js';

import { PrismaService } from '../prisma/prisma.service.js';


@Injectable()
export class ProfilesService {

  private supabase: SupabaseClient;

  constructor(private readonly prisma: PrismaService) {

    const supabaseUrl = process.env.SUPABASE_URL;

    const supabaseKey =
      process.env.SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Supabase configuration is missing');
    }

    this.supabase = createClient(
      supabaseUrl,
      supabaseKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      }
    );
  }

  // Verify the logged-in user
  async verifyUser(token: string) {

    const { data, error } =
      await this.supabase.auth.getUser(token);

    if (error || !data.user) {
      throw new UnauthorizedException(
        'Invalid or expired access token'
      );
    }

    if (!data.user.email_confirmed_at) {
      throw new UnauthorizedException(
        'Email verification required'
      );
    }

    return data.user;
  }

  // Validate date of birth and minimum age
  private validateDateOfBirth(value: string): Date {

    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException(
        'Invalid date of birth'
      );
    }

    const dob = new Date(value + 'T00:00:00Z');

    if (
      Number.isNaN(dob.getTime()) ||
      dob.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException(
        'Invalid date of birth'
      );
    }

    const today = new Date();

    let age =
      today.getUTCFullYear() - dob.getUTCFullYear();

    if (
      today.getUTCMonth() < dob.getUTCMonth() ||
      (
        today.getUTCMonth() === dob.getUTCMonth() &&
        today.getUTCDate() < dob.getUTCDate()
      )
    ) {
      age--;
    }

    if (age < 18) {
      throw new BadRequestException(
        'You must be at least 18 years old'
      );
    }

    return dob;
  }

  // Create profile if it does not already exist
  async syncProfile(token: string) {

    const user = await this.verifyUser(token);

    // Check whether profile already exists
    const existingProfile =
      await this.prisma.profile.findUnique({
        where: {
          id: user.id
        }
      });

   if (existingProfile) {

  const imageUrl =
    await this.getSignedImageUrl(

      token,

      existingProfile.profileImage

    );

  return {

    success: true,

    message: 'Profile already exists',

    profile: {

      ...existingProfile,

      profileImage: imageUrl

    }

  };

}

    const metadata = user.user_metadata;

    const fullName =
      typeof metadata.fullName === 'string'
        ? metadata.fullName.trim()
        : '';

    const username =
      typeof metadata.username === 'string'
        ? metadata.username.trim().toLowerCase()
        : '';

    const city =
      typeof metadata.city === 'string'
        ? metadata.city.trim()
        : '';

    const gender =
      typeof metadata.gender === 'string'
        ? metadata.gender
        : '';

    if (
      fullName.length < 3 ||
      fullName.length > 100 ||
      !/^[a-z0-9_]{4,50}$/.test(username) ||
      !['Male', 'Female', 'Other'].includes(gender) ||
      !city ||
      city.length > 100 ||
      typeof metadata.dateOfBirth !== 'string'
    ) {
      throw new BadRequestException(
        'Invalid or incomplete profile details'
      );
    }

    const dateOfBirth =
      this.validateDateOfBirth(metadata.dateOfBirth);

    try {

      const profile = await this.prisma.profile.upsert({

        where: {
          id: user.id
        },

        update: {},

        create: {
          id: user.id,
          fullName,
          username,
          dateOfBirth,
          gender,
          city
        }

      });

      return {
        success: true,
        message: 'Profile synchronized successfully',
        profile
      };

    } catch (error: unknown) {

      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Username or profile already exists'
        );
      }

      throw error;
    }
  }

  // Retrieve logged-in user's profile
  // Retrieve logged-in user's profile

async getMyProfile(token: string) {

  const user = await this.verifyUser(token);

  const profile =
    await this.prisma.profile.findUnique({

      where: {
        id: user.id
      }

    });

  if (!profile) {

    return {
      success: true,
      profile: null
    };

  }

  const imageUrl =
    await this.getSignedImageUrl(

      token,

      profile.profileImage

    );

  return {

    success: true,

    profile: {

      ...profile,

      profileImage: imageUrl

    }

  };

}

  // Update the logged-in user's profile
async updateMyProfile(
  token: string,
  dto: UpdateProfileDto
) {

  // Verify Supabase authentication
  const user = await this.verifyUser(token);

  const changes = Object.fromEntries(
    Object.entries(dto).filter(
      ([, value]) => value !== undefined
    )
  );

  if (Object.keys(changes).length === 0) {
    throw new BadRequestException(
      'Provide at least one profile field'
    );
  }

  const profile = await this.prisma.$transaction(
    async (tx) => {

      const existingProfile =
        await tx.profile.findUnique({
          where: {
            id: user.id
          }
        });

      if (!existingProfile) {
        throw new NotFoundException(
          'Profile not found'
        );
      }

      if (!existingProfile.isActive) {
        throw new UnauthorizedException(
          'Account is inactive'
        );
      }

      // Update only permitted fields
      const updatedProfile =
        await tx.profile.update({
          where: {
            id: user.id
          },

          data: {
            fullName: dto.fullName,
            bio: dto.bio,
            city: dto.city,
            occupation: dto.occupation,
            education: dto.education,
            interests: dto.interests,
            lookingFor: dto.lookingFor,
            interestedIn: dto.interestedIn,
            minAge: dto.minAge,
            maxAge: dto.maxAge
          }
        });

      // Validate the final age range
      if (
        updatedProfile.minAge >
        updatedProfile.maxAge
      ) {
        throw new BadRequestException(
          'Minimum age cannot exceed maximum age'
        );
      }

      // Calculate profile completion
      const profileCompleted = Boolean(
        updatedProfile.fullName &&
        updatedProfile.bio &&
        updatedProfile.city &&
        updatedProfile.profileImage &&
        updatedProfile.interests.length > 0 &&
        updatedProfile.lookingFor &&
        updatedProfile.interestedIn
      );

      return tx.profile.update({
        where: {
          id: user.id
        },

        data: {
          profileCompleted
        }
      });
    }
  );

  return {

  success: true,

  message: 'Profile updated successfully',

  profile: {

    ...profile,

    profileImage:
      await this.getSignedImageUrl(

        token,

        profile.profileImage

      )

  }

};
}

// Create a Supabase storage client
// using the logged-in user's access token

private getStorageClient(token: string) {

  return createClient(

    process.env.SUPABASE_URL!,

    process.env.SUPABASE_PUBLISHABLE_KEY!,

    {

      global: {

        headers: {

          Authorization: `Bearer ${token}`

        }

      },

      auth: {

        persistSession: false,

        autoRefreshToken: false

      }

    }

  );

}
// Generate temporary URL for private profile image

private async getSignedImageUrl(
  token: string,
  imagePath: string | null
): Promise<string | null> {

  if (!imagePath) {
    return null;
  }

  const supabase = this.getStorageClient(token);

  const { data, error } = await supabase.storage
    .from('profile-images')
    .createSignedUrl(imagePath, 3600);

  if (error || !data) {

    throw new InternalServerErrorException(
      'Unable to generate profile image URL'
    );

  }

  return data.signedUrl;

}

// Upload or replace profile picture

async uploadProfilePhoto(
  token: string,
  file: Express.Multer.File
) {

  // Verify logged-in user

  const user = await this.verifyUser(token);


  // Check whether a file was uploaded

  if (!file || !file.buffer) {

    throw new BadRequestException(
      'Please select an image'
    );

  }


  // Validate file type

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp'
  ];

  if (!allowedTypes.includes(file.mimetype)) {

    throw new BadRequestException(
      'Only JPG, PNG and WebP images are allowed'
    );

  }


  // Maximum upload size: 5 MB

  if (file.size > 5 * 1024 * 1024) {

    throw new BadRequestException(
      'Image size must be less than 5 MB'
    );

  }


  // Retrieve current profile

  const existingProfile =
    await this.prisma.profile.findUnique({

      where: {
        id: user.id
      }

    });

  if (!existingProfile) {

    throw new NotFoundException(
      'Profile not found'
    );

  }

  if (!existingProfile.isActive) {

    throw new UnauthorizedException(
      'Account is inactive'
    );

  }


  // Validate and compress the actual image

  let compressedImage: Buffer;

  try {

    const image = sharp(file.buffer, {
      limitInputPixels: 25000000,
      failOn: 'error'
    });

    const metadata = await image.metadata();

    if (
      !metadata.format ||
      !['jpeg', 'png', 'webp'].includes(
        metadata.format
      )
    ) {

      throw new Error('Unsupported image type');

    }

    compressedImage = await image

      .rotate()

      .resize(800, 800, {

        fit: 'inside',

        withoutEnlargement: true

      })

      .webp({

        quality: 82

      })

      .toBuffer();

  } catch {

    throw new BadRequestException(
      'Invalid, unsupported or oversized image'
    );

  }


  // Generate unique file path

  const imagePath =
    `${user.id}/${randomUUID()}.webp`;


  // Create authenticated Supabase client

  const supabase = this.getStorageClient(token);


  // Upload image to Supabase Storage

  const { error: uploadError } =
    await supabase.storage

      .from('profile-images')

      .upload(imagePath, compressedImage, {

        contentType: 'image/webp',

        upsert: false

      });

  if (uploadError) {

    throw new InternalServerErrorException(
      'Unable to upload profile picture'
    );

  }


  // Save image path in PostgreSQL

  const updated = await this.prisma.profile.updateMany({

    where: {

      id: user.id,

      isActive: true,

      updatedAt: existingProfile.updatedAt

    },

    data: {

      profileImage: imagePath,

      profileCompleted: Boolean(

        existingProfile.fullName &&

        existingProfile.bio &&

        existingProfile.city &&

        existingProfile.interests.length > 0 &&

        existingProfile.lookingFor &&

        existingProfile.interestedIn

      )

    }

  });


  // Avoid overwriting simultaneous profile changes

  if (updated.count === 0) {

    await supabase.storage

      .from('profile-images')

      .remove([imagePath]);

    throw new ConflictException(
      'Profile changed. Please refresh and try again.'
    );

  }


  // Remove previous profile picture

  if (existingProfile.profileImage) {

    const { error: deleteError } =
      await supabase.storage

        .from('profile-images')

        .remove([existingProfile.profileImage]);

    if (deleteError) {

      console.warn(
        'Previous profile image cleanup failed'
      );

    }

  }


  // Generate temporary URL for frontend

  const imageUrl = await this.getSignedImageUrl(

    token,

    imagePath

  );


  return {

    success: true,

    message: 'Profile picture uploaded successfully',

    profileImage: imageUrl

  };

}
// Remove profile picture

async removeProfilePhoto(token: string) {

  const user = await this.verifyUser(token);

  const profile =
    await this.prisma.profile.findUnique({

      where: {
        id: user.id
      }

    });

  if (!profile) {

    throw new NotFoundException(
      'Profile not found'
    );

  }

  if (!profile.isActive) {

    throw new UnauthorizedException(
      'Account is inactive'
    );

  }

  if (!profile.profileImage) {

    throw new BadRequestException(
      'No profile picture found'
    );

  }

  const supabase = this.getStorageClient(token);


  // Clear the database reference first

  const updated =
    await this.prisma.profile.updateMany({

      where: {

        id: user.id,

        isActive: true,

        profileImage: profile.profileImage

      },

      data: {

        profileImage: null,

        profileCompleted: false

      }

    });

  if (updated.count === 0) {

    throw new ConflictException(
      'Profile changed. Please refresh and try again.'
    );

  }


  // Delete image from Supabase Storage

  const { error } = await supabase.storage

    .from('profile-images')

    .remove([profile.profileImage]);

  if (error) {

    throw new InternalServerErrorException(
      'Photo removed from profile, but storage cleanup failed'
    );

  }

  return {

    success: true,

    message: 'Profile picture removed successfully',

    profileImage: null

  };

}

// Create backend-only storage client
// for displaying eligible profile pictures

private getDiscoveryStorageClient() {

  const supabaseUrl = process.env.SUPABASE_URL;

  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !secretKey) {

    throw new InternalServerErrorException(
      'Discovery storage configuration is missing'
    );

  }

  return createClient(

    supabaseUrl,

    secretKey,

    {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    }

  );

}
// Calculate age from date of birth

 calculateAge(dateOfBirth: Date): number {

  const today = new Date();

  const dob = new Date(dateOfBirth);

  let age =
    today.getUTCFullYear() - dob.getUTCFullYear();

  const monthDifference =
    today.getUTCMonth() - dob.getUTCMonth();

  if (

    monthDifference < 0 ||

    (
      monthDifference === 0 &&
      today.getUTCDate() < dob.getUTCDate()
    )

  ) {

    age--;

  }

  return age;

}
// Discover compatible profiles

async discoverProfiles(token: string) {

  // Verify logged-in user

  const user = await this.verifyUser(token);


  // Retrieve current user's profile

  const currentProfile =
    await this.prisma.profile.findUnique({

      where: {

        id: user.id

      }

    });


  // Validate current profile

  if (!currentProfile) {

    throw new NotFoundException(
      'Profile not found'
    );

  }


  if (!currentProfile.isActive) {

    throw new UnauthorizedException(
      'Account is inactive'
    );

  }


  if (!currentProfile.profileCompleted) {

    throw new BadRequestException(
      'Please complete your profile before discovering people'
    );

  }


  if (!currentProfile.interestedIn) {

    throw new BadRequestException(
      'Please update your dating preferences'
    );

  }


  // Calculate logged-in user's age

  const currentAge = this.calculateAge(
    currentProfile.dateOfBirth
  );


  if (currentAge < 18) {

    throw new BadRequestException(
      'You must be at least 18 years old'
    );

  }


  // Find compatible profiles

  const profiles =
  await this.prisma.profile.findMany({

    where: {

      // Exclude current user

      id: {
        not: user.id
      },

      // Exclude profiles already liked
      // or passed by the current user

      receivedSwipes: {

        none: {
          senderId: user.id
        }

      },

      // Exclude existing matches

      matchesAsUserOne: {

        none: {
          userTwoId: user.id
        }

      },

      matchesAsUserTwo: {

        none: {
          userOneId: user.id
        }

      },

      // Only active and completed profiles

      isActive: true,

      profileCompleted: true,

        profileImage: {

          not: null

        },

        // Match current user's gender preference

        ...(currentProfile.interestedIn !== 'Everyone'

          ? {

              gender: currentProfile.interestedIn

            }

          : {}

        ),

        // Check the other user's gender preference

        interestedIn: {

          in: [

            currentProfile.gender,

            'Everyone'

          ]

        },

        // Check the other user's age preferences

        minAge: {

          lte: currentAge

        },

        maxAge: {

          gte: currentAge

        }

      },


      // Select only fields needed for discovery

      select: {

        id: true,

        fullName: true,

        username: true,

        dateOfBirth: true,

        gender: true,

        city: true,

        bio: true,

        occupation: true,

        education: true,

        interests: true,

        lookingFor: true,

        profileImage: true

      },

      orderBy: [

        {
          createdAt: 'desc'
        },

        {
          id: 'asc'
        }

      ]

    });


  // Filter using current user's age preference

  const eligibleProfiles = profiles.filter(

    (profile) => {

      const age = this.calculateAge(
        profile.dateOfBirth
      );

      return (

        age >= 18 &&

        age >= currentProfile.minAge &&

        age <= currentProfile.maxAge

      );

    }

  );


  // Return empty list if no profiles match

  if (eligibleProfiles.length === 0) {

    return {

      success: true,

      message: 'No matching profiles found',

      totalProfiles: 0,

      profiles: []

    };

  }


  // Create storage client

  const supabase =
    this.getDiscoveryStorageClient();


  // Prepare discovery cards

  const discoveredProfiles = await Promise.all(

    eligibleProfiles.slice(0, 20).map(

      async (profile) => {

        // Calculate age

        const age = this.calculateAge(
          profile.dateOfBirth
        );


        // Find common interests

        const commonInterests =
          profile.interests.filter(

            (interest) =>

              currentProfile.interests.some(

                (myInterest) =>

                  myInterest.toLowerCase() ===
                  interest.toLowerCase()

              )

          );


        // Generate temporary profile picture URL

        let imageUrl: string | null = null;

        const imagePath = profile.profileImage;

        // Only sign images belonging to this profile

        if (

          imagePath &&

          imagePath.startsWith(`${profile.id}/`) &&

          /^[a-f0-9-]+\.webp$/i.test(
            imagePath.slice(profile.id.length + 1)
          )

        ) {

          const { data, error } =
            await supabase.storage

              .from('profile-images')

              .createSignedUrl(imagePath, 900);

          if (!error && data) {

            imageUrl = data.signedUrl;

          }

        }


        // Return public discovery details

        return {

          id: profile.id,

          fullName: profile.fullName,

          username: profile.username,

          age,

          gender: profile.gender,

          city: profile.city,

          bio: profile.bio,

          occupation: profile.occupation,

          education: profile.education,

          interests: profile.interests,

          commonInterests,

          lookingFor: profile.lookingFor,

          profileImage: imageUrl

        };

      }

    )

  );


  // Return final response

  return {

    success: true,

    message: 'Profiles retrieved successfully',

    totalProfiles: discoveredProfiles.length,

    profiles: discoveredProfiles

  };

}
// Generate temporary profile photo URL for a match

async getMatchedProfileImage(
  profileId: string,
  imagePath: string | null
): Promise<string | null> {

  if (!imagePath) {
    return null;
  }

  // Verify that the image belongs to this profile

  if (
    !imagePath.startsWith(`${profileId}/`) ||
    !/^[a-f0-9-]+\.webp$/i.test(
      imagePath.slice(profileId.length + 1)
    )
  ) {
    return null;
  }

  const supabase =
    this.getDiscoveryStorageClient();

  const { data, error } =
    await supabase.storage
      .from('profile-images')
      .createSignedUrl(imagePath, 900);

  if (error || !data) {
    return null;
  }

  return data.signedUrl;

}
}