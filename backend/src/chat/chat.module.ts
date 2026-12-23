import { Module } from '@nestjs/common';

import { ChatController }
  from './chat.controller.js';

import { ChatService }
  from './chat.service.js';

import { ChatGateway }
  from './chat.gateway.js';

import { ProfilesModule }
  from '../profiles/profiles.module.js';

@Module({

  imports: [
    ProfilesModule
  ],

  controllers: [
    ChatController
  ],

  providers: [
    ChatService,
    ChatGateway
  ],

  exports: [
    ChatService,
    ChatGateway
  ]

})
export class ChatModule {}