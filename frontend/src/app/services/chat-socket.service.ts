import {
  Injectable,
  inject,
  signal,
  OnDestroy
} from '@angular/core';

import { io, Socket } from 'socket.io-client';

import { Subject } from 'rxjs';

import { AuthService } from './auth.service';

import { environment }
  from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ChatSocketService implements OnDestroy {

  private authService = inject(AuthService);

  private socket: Socket | null = null;

  private reconnectTimer:
    ReturnType<typeof setTimeout> | null = null;

  private reconnectAttempts = 0;

  private shouldReconnect = false;

  // Socket connection status

  connected = signal(false);

  // New message notification

  private newMessageSubject = new Subject<void>();

  newMessage$ =
    this.newMessageSubject.asObservable();

  // Message read notification

  private messagesReadSubject = new Subject<void>();

  messagesRead$ =
    this.messagesReadSubject.asObservable();

  // Connection notification

  private connectionSubject = new Subject<void>();

  connection$ =
    this.connectionSubject.asObservable();

  // Establish socket connection

  connect(): void {

    this.shouldReconnect = true;

    if (this.socket) {
      return;
    }

    const socket = io(
      `${environment.apiUrl}/chat`,
      {
        autoConnect: false,

        reconnection: false,

        auth: async (callback) => {

          try {

            const token =
              await this.authService.getAccessToken();

            if (this.socket !== socket) {
              return;
            }

            if (!token) {
              this.disconnect();
              return;
            }

            callback({
              token
            });

          } catch {

            if (this.socket === socket) {
              this.disconnect();
            }

          }

        }
      }
    );

    this.socket = socket;

    this.registerEvents(socket);

    socket.connect();

  }

  // Register server events

  private registerEvents(socket: Socket): void {

    // Connection established

    socket.on('connect', () => {

      console.log('Chat socket connected');

      this.connected.set(true);

      this.reconnectAttempts = 0;

      this.clearReconnectTimer();

      this.connectionSubject.next();

    });

    // Backend confirms authentication

    socket.on('chatConnected', () => {

      console.log('Chat authentication successful');

    });

    // New message received

    socket.on('newMessage', () => {

      this.newMessageSubject.next();

    });

    // Messages marked as read

    socket.on('messagesRead', () => {

      this.messagesReadSubject.next();

    });

    // Access token expired

    socket.on('sessionExpired', () => {

      this.connected.set(false);

      this.scheduleReconnect();

    });

    // Connection lost

    socket.on('disconnect', (reason) => {

      console.log('Chat disconnected:', reason);

      this.connected.set(false);

      this.scheduleReconnect();

    });

    // Connection failed

    socket.on('connect_error', (error) => {

      console.error(
        'Chat connection failed:',
        error.message
      );

      this.connected.set(false);

      this.scheduleReconnect();

    });

  }

  // Reconnect with a fresh access token

  private scheduleReconnect(): void {

    if (
      !this.shouldReconnect ||
      this.reconnectTimer ||
      !this.socket
    ) {
      return;
    }

    const delay = Math.min(
      2000 * Math.pow(2, this.reconnectAttempts),
      30000
    );

    this.reconnectAttempts++;

    this.reconnectTimer = setTimeout(() => {

      this.reconnectTimer = null;

      if (
        this.shouldReconnect &&
        this.socket &&
        !this.socket.connected
      ) {

        this.socket.connect();

      }

    }, delay);

  }

  // Clear pending reconnection

  private clearReconnectTimer(): void {

    if (this.reconnectTimer !== null) {

      clearTimeout(this.reconnectTimer);

      this.reconnectTimer = null;

    }

  }

  // Disconnect when user logs out

  disconnect(): void {

    this.shouldReconnect = false;

    this.clearReconnectTimer();

    if (this.socket) {

      this.socket.removeAllListeners();

      this.socket.disconnect();

      this.socket = null;

    }

    this.connected.set(false);

    this.reconnectAttempts = 0;

  }

  // Cleanup

  ngOnDestroy(): void {

    this.disconnect();

    this.newMessageSubject.complete();

    this.messagesReadSubject.complete();

    this.connectionSubject.complete();

  }

}