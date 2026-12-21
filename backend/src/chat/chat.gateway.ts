import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect
} from '@nestjs/websockets';

import { Logger } from '@nestjs/common';

import {
  Namespace,
  Socket
} from 'socket.io';

import { ChatService } from './chat.service.js';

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
    private readonly chatService: ChatService
  ) {}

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