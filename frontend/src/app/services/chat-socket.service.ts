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

export interface VoiceSignal {
  callId: string;
  kind: 'offer' | 'answer' | 'ice';
  data: string;
}

  export interface IncomingVoiceCall {
  callId: string;
  matchId: string;
  callerId: string;
  createdAt: string;
}

@Injectable({
  providedIn: 'root'
})
export class ChatSocketService implements OnDestroy {

  private authService = inject(AuthService);

  private readonly voiceSignalSubject = new Subject<VoiceSignal>();
  readonly voiceSignal$ = this.voiceSignalSubject.asObservable();

  private readonly voiceSocketClosedSubject = new Subject<void>();
  readonly voiceSocketClosed$ = this.voiceSocketClosedSubject.asObservable();

  async sendVoiceSignal(signal: VoiceSignal): Promise<void> {
    const socket = this.socket;

    if (!socket?.connected) {
      throw new Error('Call socket is offline');
    }

    const response = await socket
      .timeout(8000)
      .emitWithAck('voiceCallSignal', signal);

    if (response?.success !== true) {
      throw new Error('The server rejected the call signal');
    }
  }

  private readonly voiceCallStatusSubject = new Subject<{ 
    callId: string;
    status: 'ACCEPTED' | 'DECLINED' | 'CANCELED' | 'ENDED';
  }>();

  readonly voiceCallStatus$ = this.voiceCallStatusSubject.asObservable();

  readonly incomingVoiceCall = signal<IncomingVoiceCall | null>(null);

  private incomingCallTimer: ReturnType<typeof setTimeout> | null = null;

  private clearIncomingVoiceCall(): void {
    if (this.incomingCallTimer !== null) {
      clearTimeout(this.incomingCallTimer);
      this.incomingCallTimer = null;
    }

    this.incomingVoiceCall.set(null);
  }

  dismissIncomingVoiceCall(callId: string): void {
    if (this.incomingVoiceCall()?.callId === callId) {
      this.clearIncomingVoiceCall();
    }
  }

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


  private activeConsumers = 0;

acquireConnection(): () => void {
  this.activeConsumers++;
  this.connect();

  let released = false;

  return () => {
    if (released) {
      return;
    }

    released = true;
    this.activeConsumers--;

    if (this.activeConsumers === 0) {
      this.disconnect();
    }
  };
}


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

    socket.on('voiceCallIncoming', (call: IncomingVoiceCall) => {
      const remainingMs = Date.parse(call.createdAt) + 45_000 - Date.now();

      if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
        return;
      }

      this.clearIncomingVoiceCall();
      this.incomingVoiceCall.set(call);

      this.incomingCallTimer = setTimeout(
        () => this.clearIncomingVoiceCall(),
        Math.min(remainingMs, 45_000)
      );
    });

    socket.on('voiceCallSignal', (signal: VoiceSignal) => {
      this.voiceSignalSubject.next(signal);
    });

    socket.on('voiceCallStatusChanged', (event: {
      callId: string;
      status: 'ACCEPTED' | 'DECLINED' | 'CANCELED' | 'ENDED';
    }) => {
      if (this.incomingVoiceCall()?.callId === event.callId) {
        this.dismissIncomingVoiceCall(event.callId);
      }
      this.voiceCallStatusSubject.next(event);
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

      this.voiceSocketClosedSubject.next();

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

    this.voiceSocketClosedSubject.next();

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

    this.voiceSignalSubject.complete();
    this.voiceSocketClosedSubject.complete();

    this.newMessageSubject.complete();

    this.messagesReadSubject.complete();

    this.connectionSubject.complete();

    this.voiceCallStatusSubject.complete();

  }

}