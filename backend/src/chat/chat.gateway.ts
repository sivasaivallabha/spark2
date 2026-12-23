import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
  SubscribeMessage
} from '@nestjs/websockets';

import { Logger } from '@nestjs/common';

import {
  Namespace,
  Socket
} from 'socket.io';

import { ChatService } from './chat.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

type VoiceSignalKind = 'offer' | 'answer' | 'ice';

interface VoiceSignal {
  callId: string;
  kind: VoiceSignalKind;
  data: string;
}

@WebSocketGateway({

  namespace: '/chat',

  cors: {

    origin: [
      'http://localhost:4200',
      'http://127.0.0.1:4200',
      'https://localhost',
      'http://localhost',
      'capacitor://localhost'
    ],

    credentials: true

  }

})
export class ChatGateway implements
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect {

  @WebSocketServer()
  server!: Namespace;

  private readonly logger =
    new Logger(ChatGateway.name);

  constructor(
    private readonly chatService: ChatService,
    private readonly prisma: PrismaService
  ) { }

  // Authenticate every new socket connection

  afterInit(server: Namespace): void {

    server.use(async (socket, next) => {

      try {

        const token = socket.handshake.auth?.token;

        if (
          typeof token !== 'string' ||
          !token.trim()
        ) {

          return next(
            new Error('Authentication required')
          );

        }

        const user =
          await this.chatService.verifyChatUser(token);

        // Get expiry from the verified access token

        const payload = JSON.parse(
          Buffer.from(
            token.split('.')[1],
            'base64url'
          ).toString('utf8')
        );

        if (
          typeof payload.exp !== 'number' ||
          payload.exp * 1000 <= Date.now()
        ) {

          return next(
            new Error('Access token expired')
          );

        }

        socket.data.userId = user.id;

        socket.data.expiresAt = payload.exp * 1000;

        await socket.join(`user:${user.id}`);

        next();

      } catch {

        next(new Error('Authentication failed'));

      }

    });

    this.logger.log(
      'Chat WebSocket Gateway initialized'
    );

  }

  // Handle successful connection

  handleConnection(client: Socket): void {

    const remainingTime =
      client.data.expiresAt - Date.now();

    if (remainingTime <= 0) {

      client.disconnect(true);

      return;

    }

    // Disconnect when authentication expires

    const expiryTimer = setTimeout(() => {

      client.emit('sessionExpired');

      client.disconnect(true);

    }, Math.min(remainingTime, 2147483647));

    client.once('disconnect', () => {

      clearTimeout(expiryTimer);

    });

    this.logger.log(
      `Chat client connected: ${client.id}`
    );

    client.emit('chatConnected', {
      success: true,
      message: 'Connected to real-time chat'
    });

  }

  // Handle disconnection

  handleDisconnect(client: Socket): void {

    this.logger.log(
      `Chat client disconnected: ${client.id}`
    );

  }

  // Notify both users about a new message

  notifyNewMessage(
    senderId: string,
    receiverId: string
  ): void {

    this.server
      .to(`user:${receiverId}`)
      .to(`user:${senderId}`)
      .emit('newMessage', {
        refresh: true
      });

  }



  notifyIncomingVoiceCall(call: {
    id: string;
    matchId: string;
    callerId: string;
    recipientId: string;
    createdAt: Date;
  }): void {
    this.server.to(`user:${call.recipientId}`).emit('voiceCallIncoming', {
      callId: call.id,
      matchId: call.matchId,
      callerId: call.callerId,
      createdAt: call.createdAt.toISOString()
    });
  }


  notifyVoiceCallStatus(call: {
    id: string;
    matchId: string;
    callerId: string;
    recipientId: string;
    status: string;
  }): void {
    this.server
      .to(`user:${call.callerId}`)
      .to(`user:${call.recipientId}`)
      .emit('voiceCallStatusChanged', {
        callId: call.id,
        matchId: call.matchId,
        status: call.status
      });
  }

  @SubscribeMessage('voiceCallSignal')
  async handleVoiceCallSignal(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: unknown
  ) {
    const userId: unknown = socket.data.userId;

    if (typeof userId !== 'string') {
      return { success: false, message: 'Authentication required' };
    }

    if (!this.isVoiceSignal(payload)) {
      return { success: false, message: 'Invalid call signal' };
    }

    const call = await this.prisma.voiceCall.findFirst({
      where: {
        id: payload.callId,
        status: { in: ['ACCEPTED', 'CONNECTED'] },
        OR: [{ callerId: userId }, { recipientId: userId }],
        match: {
          isActive: true,
          userOne: { isActive: true },
          userTwo: { isActive: true }
        }
      },
      select: { callerId: true, recipientId: true }
    });

    if (!call) {
      return { success: false, message: 'Call is unavailable' };
    }

    const isCaller = call.callerId === userId;

    if (
      (payload.kind === 'offer' && !isCaller) ||
      (payload.kind === 'answer' && isCaller)
    ) {
      return { success: false, message: 'Invalid signal for this participant' };
    }

    const peerId = isCaller ? call.recipientId : call.callerId;

    this.server.to(`user:${peerId}`).emit('voiceCallSignal', {
      callId: payload.callId,
      kind: payload.kind,
      data: payload.data
    });

    return { success: true };
  }

  private isVoiceSignal(value: unknown): value is VoiceSignal {
    if (typeof value !== 'object' || value === null) {
      return false;
    }

    const signal = value as Partial<VoiceSignal>;

    return (
      typeof signal.callId === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(signal.callId) &&
      (signal.kind === 'offer' || signal.kind === 'answer' || signal.kind === 'ice') &&
      typeof signal.data === 'string' &&
      signal.data.length > 0 &&
      signal.data.length <= 32_768
    );
  }

  // Notify both users about read receipts

  notifyMessagesRead(
    readerId: string,
    otherUserId: string
  ): void {

    this.server
      .to(`user:${otherUserId}`)
      .to(`user:${readerId}`)
      .emit('messagesRead', {
        refresh: true
      });

  }

}