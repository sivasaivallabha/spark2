import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Headers,
  UnauthorizedException,
  HttpCode,
  UseInterceptors,
  UploadedFile
} from '@nestjs/common';
import multer from 'multer';
import { FileInterceptor }
  from '@nestjs/platform-express';

import { ProfilesService }
  from './profiles.service.js';

import { UpdateProfileDto }
  from './dto/update-profile.dto.js';


@Controller('profiles')
export class ProfilesController {

  constructor(
    private readonly profilesService: ProfilesService
  ) {}


  // Extract access token

  private extractToken(
    authorization?: string
  ): string {

    const match =
      authorization?.match(/^Bearer\s+(\S+)$/i);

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

    const token =
      this.extractToken(authorization);

    return this.profilesService.syncProfile(token);

  }


  // Get current profile

  @Get('me')

  async getMyProfile(

    @Headers('authorization') authorization?: string

  ) {

    const token =
      this.extractToken(authorization);

    return this.profilesService.getMyProfile(token);

  }


  // Update profile details

  @Patch('me')
  @HttpCode(200)

  async updateMyProfile(

    @Body() dto: UpdateProfileDto,

    @Headers('authorization') authorization?: string

  ) {

    const token =
      this.extractToken(authorization);

    return this.profilesService.updateMyProfile(
      token,
      dto
    );

  }


  // Upload profile picture

  @Post('upload-photo')
  @HttpCode(200)

  @UseInterceptors(

    FileInterceptor('photo', {

      limits: {

        fileSize: 5 * 1024 * 1024,

        files: 1,

        fields: 0

      }

    })

  )

  async uploadProfilePhoto(

    @UploadedFile() file: Express.Multer.File,

    @Headers('authorization') authorization?: string

  ) {

    const token =
      this.extractToken(authorization);

    return this.profilesService.uploadProfilePhoto(

      token,

      file

    );

  }


  // Remove profile picture

  @Delete('remove-photo')
  @HttpCode(200)

  async removeProfilePhoto(

    @Headers('authorization') authorization?: string

  ) {

    const token =
      this.extractToken(authorization);

    return this.profilesService.removeProfilePhoto(
      token
    );

  }
  // Discover compatible users

@Get('discover')

async discoverProfiles(

  @Headers('authorization') authorization?: string

) {

  const token =
    this.extractToken(authorization);

  return this.profilesService.discoverProfiles(
    token
  );

}
}