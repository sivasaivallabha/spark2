import 'dotenv/config';

import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException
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
  private async verifyUser(token: string) {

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
      return {
        success: true,
        message: 'Profile already exists',
        profile: existingProfile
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
  async getMyProfile(token: string) {

    const user = await this.verifyUser(token);

    const profile = await this.prisma.profile.findUnique({
      where: {
        id: user.id
      }
    });

    return {
      success: true,
      profile
    };
  }
}