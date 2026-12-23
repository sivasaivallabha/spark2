import { Module } from '@nestjs/common';

import { ProfilesModule } from '../profiles/profiles.module.js';
import { VoiceCallsController } from './voice-calls.controller.js';
import { VoiceCallsService } from './voice-calls.service.js';
import {ChatModule} from "../chat/chat.module.js";
@Module({
  imports: [ProfilesModule, ChatModule],
  controllers: [VoiceCallsController],
  providers: [VoiceCallsService]
})
export class VoiceCallsModule {}