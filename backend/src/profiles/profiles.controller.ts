import {
  Controller,
  Get,
  Post,
  Headers,
  UnauthorizedException,
  HttpCode
} from '@nestjs/common';

import { ProfilesService } from './profiles.service.js';

@Controller('profiles')
export class ProfilesController {

  constructor(
    private readonly profilesService: ProfilesService
  ) {}

  // Extract access token from Authorization header
  private extractToken(authorization?: string): string {

    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      throw new UnauthorizedException(
        'Access token is required'
      );
    }

    return match[1];
  }

  // Create or retrieve profile
  @Post('sync')
  @HttpCode(200)
  async syncProfile(
    @Headers('authorization') authorization?: string
  ) {

    const token = this.extractToken(authorization);

    return this.profilesService.syncProfile(token);
  }

  // Get current user's profile
  @Get('me')
  async getMyProfile(
    @Headers('authorization') authorization?: string
  ) {

    const token = this.extractToken(authorization);

    return this.profilesService.getMyProfile(token);
  }
}