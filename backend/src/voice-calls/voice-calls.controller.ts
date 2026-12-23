import {
  Body,
  Controller,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UnauthorizedException
} from '@nestjs/common';

import { ChatGateway } from '../chat/chat.gateway.js';
import { VoiceCallsService } from './voice-calls.service.js';

@Controller('voice-calls')
export class VoiceCallsController {
  constructor(
    private readonly voiceCalls: VoiceCallsService,
    private readonly chatGateway: ChatGateway
  ) {}

  @Post('start')
  async start(
    @Body('matchId', new ParseUUIDPipe()) matchId: string,
    @Headers('authorization') authorization?: string
  ) {
    const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) {
      throw new UnauthorizedException('Access token is required');
    }

    const { call, isNew } = await this.voiceCalls.startCall(token, matchId);

    if (isNew) {
      this.chatGateway.notifyIncomingVoiceCall(call);
    }

    return { success: true, call };
  }

  @Patch(':callId/accept')
  async accept(
    @Param('callId', new ParseUUIDPipe()) callId: string,
    @Headers('authorization') authorization?: string
  ) {
    return this.respond(callId, 'ACCEPTED', authorization);
  }

  @Patch(':callId/decline')
  async decline(
    @Param('callId', new ParseUUIDPipe()) callId: string,
    @Headers('authorization') authorization?: string
  ) {
    return this.respond(callId, 'DECLINED', authorization);
  }

  @Patch(':callId/end')
  async end(
    @Param('callId', new ParseUUIDPipe()) callId: string,
    @Headers('authorization') authorization?: string
  ) {
    const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) {
      throw new UnauthorizedException('Access token is required');
    }

    const call = await this.voiceCalls.endCall(token, callId);
    this.chatGateway.notifyVoiceCallStatus(call);
    return { success: true, call };
  }

  private async respond(
    callId: string,
    decision: 'ACCEPTED' | 'DECLINED',
    authorization?: string
  ) {
    const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) {
      throw new UnauthorizedException('Access token is required');
    }

    const call = await this.voiceCalls.respondToCall(token, callId, decision);
    this.chatGateway.notifyVoiceCallStatus(call);
    return { success: true, call };
  }
}