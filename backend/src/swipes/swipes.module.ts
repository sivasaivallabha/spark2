import { Module } from '@nestjs/common';

import { SwipesService }
  from './swipes.service.js';

import { SwipesController }
  from './swipes.controller.js';

import { ProfilesModule }
  from '../profiles/profiles.module.js';

@Module({
  imports: [ProfilesModule],
  providers: [SwipesService],
  controllers: [SwipesController],
  exports: [SwipesService]
})
export class SwipesModule {}