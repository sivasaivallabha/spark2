import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Query,
  Headers,
  HttpCode,
  UnauthorizedException
} from '@nestjs/common';

import { ChatService }
  from './chat.service.js';

import { ChatGateway }
  from './chat.gateway.js';

import { SendMessageDto }
  from './dto/send-message.dto.js';

import { MessageHistoryDto }
  from './dto/message-history.dto.js';

import { ReadMessageDto }
  from './dto/read-message.dto.js';

@Controller('chat')
export class ChatController {

  constructor(

    private readonly chatService: ChatService,

    private readonly chatGateway: ChatGateway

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

  // Send message

  @Post('send')
  @HttpCode(200)
  async sendMessage(

    @Body() dto: SendMessageDto,

    @Headers('authorization')
    authorization?: string

  ) {

    const token =
      this.extractToken(authorization);

    const result =
      await this.chatService.sendMessage(
        token,
        dto
      );

    // Notify connected devices

    if (!result.isDuplicate) {

      this.chatGateway.notifyNewMessage(
        result.data.senderId,
        result.receiverId
      );

    }

    return result;

  }

  // Retrieve message history

  @Get('history')
  async getMessageHistory(

    @Query() dto: MessageHistoryDto,

    @Headers('authorization')
    authorization?: string

  ) {

    const token =
      this.extractToken(authorization);

    return this.chatService.getMessageHistory(
      token,
      dto
    );

  }

  // Retrieve conversations

  @Get('conversations')
  async getConversations(

    @Headers('authorization')
    authorization?: string

  ) {

    const token =
      this.extractToken(authorization);

    return this.chatService.getConversations(
      token
    );

  }

  // Mark messages as read

  @Patch('read')
  @HttpCode(200)
  async markMessagesAsRead(

    @Body() dto: ReadMessageDto,

    @Headers('authorization')
    authorization?: string

  ) {

    const token =
      this.extractToken(authorization);

    const result =
      await this.chatService.markMessagesAsRead(
        token,
        dto.matchId
      );

    // Send real-time read receipt notification

    if (result.updatedCount > 0) {

      this.chatGateway.notifyMessagesRead(
        result.readerId,
        result.otherUserId
      );

    }

    return result;

  }

  // Retrieve unread count

  @Get('unread-count')
  async getUnreadCount(

    @Headers('authorization')
    authorization?: string

  ) {

    const token =
      this.extractToken(authorization);

    return this.chatService.getUnreadCount(
      token
    );

  }

}