import {
  Controller,
  Get,
  Post,
  Body,
  Headers,
  HttpCode,
  UnauthorizedException
} from '@nestjs/common';

import { SwipesService }
  from './swipes.service.js';

import { SwipeDto }
  from './dto/swipe.dto.js';

@Controller('swipes')
export class SwipesController {

  constructor(
    private readonly swipesService: SwipesService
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

  // Like a profile

  @Post('like')
  @HttpCode(200)
  async likeProfile(
    @Body() dto: SwipeDto,
    @Headers('authorization') authorization?: string
  ) {

    const token =
      this.extractToken(authorization);

    return this.swipesService.likeProfile(
      token,
      dto.receiverId
    );

  }

  // Pass a profile

  @Post('pass')
  @HttpCode(200)
  async passProfile(
    @Body() dto: SwipeDto,
    @Headers('authorization') authorization?: string
  ) {

    const token =
      this.extractToken(authorization);

    return this.swipesService.passProfile(
      token,
      dto.receiverId
    );

  }

  // Retrieve mutual matches

  @Get('matches')
  async getMyMatches(
    @Headers('authorization') authorization?: string
  ) {

    const token =
      this.extractToken(authorization);

    return this.swipesService.getMyMatches(token);

  }

}