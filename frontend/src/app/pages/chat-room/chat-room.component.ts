import {
  Component,
  OnInit,
  OnDestroy,
  ViewChild,
  ElementRef,
  inject,
  signal
} from '@angular/core';

import { CommonModule } from '@angular/common';

import { FormsModule } from '@angular/forms';

import {
  ActivatedRoute,
  Router
} from '@angular/router';

import {
  HttpErrorResponse
} from '@angular/common/http';

import { Subscription } from 'rxjs';

import {
  ChatService,
  ChatMessage,
  ChatProfile
} from '../../services/chat.service';

import {
  ChatSocketService
} from '../../services/chat-socket.service';

// Message displayed in the chat screen

interface DisplayMessage extends ChatMessage {

  sending?: boolean;

  failed?: boolean;

}

@Component({
  selector: 'app-chat-room',
  standalone: true,

  imports: [
    CommonModule,
    FormsModule
  ],

  templateUrl: './chat-room.component.html',
  styleUrl: './chat-room.component.css'
})
export class ChatRoomComponent
  implements OnInit, OnDestroy {

  private chatService = inject(ChatService);

  private chatSocketService =
    inject(ChatSocketService);

  private route = inject(ActivatedRoute);

  private router = inject(Router);

  private subscriptions = new Subscription();

  private destroyed = false;

  private refreshing = false;

  private refreshPending = false;

  private markingAsRead = false;

  private initialized = false;

  @ViewChild('messagesContainer')
  messagesContainer?: ElementRef<HTMLDivElement>;

  // Current conversation

  matchId = '';

  currentUserId = signal('');

  otherUser = signal<ChatProfile | null>(null);

  // Messages

  messages = signal<DisplayMessage[]>([]);

  messageText = '';

  // Loading states

  loading = signal(true);

  loadingOlder = signal(false);

  sending = signal(false);

  // Error messages

  errorMessage = signal('');

  actionError = signal('');

  // Pagination

  hasMore = signal(false);

  nextCursor = signal<string | null>(null);

  // Profile image fallback

  imageFailed = signal(false);

  // Socket connection status

  connected = this.chatSocketService.connected;

  // Initialize chat room

  async ngOnInit(): Promise<void> {

    this.matchId =
      this.route.snapshot.paramMap.get('matchId')
      ?? '';

    if (!this.matchId) {

      await this.router.navigate(['/chats']);

      return;

    }

    this.registerSocketEvents();

    this.chatSocketService.connect();

    document.addEventListener(
      'visibilitychange',
      this.handleVisibilityChange
    );

    await this.loadChatRoom();

  }

  // Load conversation details and messages

  async loadChatRoom(): Promise<void> {

    this.loading.set(true);

    this.errorMessage.set('');

    this.actionError.set('');

    this.initialized = false;

    try {

      const [
        conversationResponse,
        historyResponse
      ] = await Promise.all([

        this.chatService.getConversations(),

        this.chatService.getChatHistory(
          this.matchId,
          null,
          30
        )

      ]);

      if (this.destroyed) {
        return;
      }

      const conversation =
        conversationResponse.conversations.find(
          item => item.matchId === this.matchId
        );

      if (!conversation) {

        this.errorMessage.set(
          'This conversation is no longer available.'
        );

        return;

      }

      this.otherUser.set(conversation.profile);

      this.currentUserId.set(
        historyResponse.currentUserId
      );

      this.messages.set(
        historyResponse.messages
      );

      this.hasMore.set(
        historyResponse.hasMore
      );

      this.nextCursor.set(
        historyResponse.nextCursor
      );

      this.initialized = true;

      this.scrollToBottom();

      if (this.refreshPending) {

        this.refreshPending = false;

        void this.refreshMessages();

      }

    } catch (error: unknown) {

      await this.handleError(error);

    } finally {

      this.loading.set(false);

    }

  }

  // Listen for real-time socket notifications

  private registerSocketEvents(): void {

    // New messages

    this.subscriptions.add(

      this.chatSocketService.newMessage$
        .subscribe(() => {

          void this.refreshMessages();

        })

    );

    // Read receipts

    this.subscriptions.add(

      this.chatSocketService.messagesRead$
        .subscribe(() => {

          void this.refreshMessages();

        })

    );

    // Refresh after reconnecting

    this.subscriptions.add(

      this.chatSocketService.connection$
        .subscribe(() => {

          void this.refreshMessages();

        })

    );

  }

  // Refresh when returning to the application

  private handleVisibilityChange = (): void => {

    if (document.visibilityState === 'visible') {

      this.chatSocketService.connect();

      void this.refreshMessages();

    }

  };

  // Merge server messages without duplicates

  private mergeMessages(
    incoming: ChatMessage[]
  ): void {

    this.messages.update(existing => {

      const messageMap =
        new Map<string, DisplayMessage>();

      for (const message of existing) {

        const key =
          `${message.senderId}:${message.clientMessageId}`;

        messageMap.set(key, message);

      }

      for (const message of incoming) {

        const key =
          `${message.senderId}:${message.clientMessageId}`;

        const previous = messageMap.get(key);

        messageMap.set(key, {

          ...message,

          readAt:
            message.readAt ??
            previous?.readAt ??
            null,

          sending: false,

          failed: false

        });

      }

      return Array.from(messageMap.values())
        .sort((a, b) => {

          const difference =
            new Date(a.createdAt).getTime() -
            new Date(b.createdAt).getTime();

          return difference ||
            a.id.localeCompare(b.id);

        });

    });

  }

  // Retrieve latest messages silently

  async refreshMessages(): Promise<void> {

    if (this.destroyed) {
      return;
    }

    if (
      !this.initialized ||
      this.refreshing
    ) {

      this.refreshPending = true;

      return;

    }

    this.refreshing = true;

    const shouldScroll = this.isNearBottom();

    try {

      const existingIds = new Set(

        this.messages()
          .filter(message =>
            !message.sending && !message.failed
          )
          .map(message => message.id)

      );

      let cursor: string | null = null;

      const received: ChatMessage[] = [];

      // Retrieve missed messages after reconnection

      while (!this.destroyed) {

        const response =
          await this.chatService.getChatHistory(
            this.matchId,
            cursor,
            50
          );

        if (this.destroyed) {
          return;
        }

        received.push(...response.messages);

        const foundExisting =
          response.messages.some(
            message => existingIds.has(message.id)
          );

        if (
          foundExisting ||
          !response.hasMore ||
          !response.nextCursor ||
          response.nextCursor === cursor
        ) {

          break;

        }

        cursor = response.nextCursor;

      }

      this.mergeMessages(received);

      this.actionError.set('');

      if (shouldScroll) {

        this.scrollToBottom();

      }

    } catch (error: unknown) {

      if (
        error instanceof HttpErrorResponse &&
        error.status === 401
      ) {

        await this.handleError(error);

        return;

      }

      this.actionError.set(
        'Unable to refresh messages.'
      );

    } finally {

      this.refreshing = false;

      if (
        this.refreshPending &&
        !this.destroyed
      ) {

        this.refreshPending = false;

        void this.refreshMessages();

      }

    }

  }

  // Send a new message

  async sendMessage(): Promise<void> {

    const content = this.messageText.trim();

    if (
      !content ||
      this.sending() ||
      !this.initialized
    ) {
      return;
    }

    if (content.length > 2000) {

      this.actionError.set(
        'Message cannot exceed 2000 characters.'
      );

      return;

    }

    const clientMessageId =
      this.chatService.generateMessageId();

    const currentTime = new Date().toISOString();

    // Immediately display outgoing message

    const temporaryMessage: DisplayMessage = {

      id: clientMessageId,

      matchId: this.matchId,

      senderId: this.currentUserId(),

      clientMessageId,

      content,

      readAt: null,

      createdAt: currentTime,

      updatedAt: currentTime,

      sending: true,

      failed: false

    };

    this.messages.update(messages => [
      ...messages,
      temporaryMessage
    ]);

    this.messageText = '';

    this.actionError.set('');

    this.scrollToBottom();

    await this.submitMessage(temporaryMessage);

  }

  // Save outgoing message through backend

  private async submitMessage(
    message: DisplayMessage
  ): Promise<void> {

    this.sending.set(true);

    try {

      const response =
        await this.chatService.sendMessage(

          this.matchId,

          message.content,

          message.clientMessageId

        );

      if (this.destroyed) {
        return;
      }

      if (!response.success) {

        throw new Error('Unable to send message');

      }

      this.mergeMessages([response.data]);

      this.scrollToBottom();

    } catch (error: unknown) {

      this.messages.update(messages =>

        messages.map(item => {

          if (
            item.clientMessageId ===
              message.clientMessageId &&
            item.senderId === this.currentUserId() &&
            item.sending
          ) {

            return {

              ...item,

              sending: false,

              failed: true

            };

          }

          return item;

        })

      );

      if (
        error instanceof HttpErrorResponse &&
        error.status === 401
      ) {

        await this.handleError(error);

      } else {

        this.actionError.set(
          'Message failed to send. Tap retry.'
        );

      }

    } finally {

      this.sending.set(false);

    }

  }

  // Retry failed message using the same ID

  async retryMessage(
    message: DisplayMessage
  ): Promise<void> {

    if (
      !message.failed ||
      this.sending() ||
      !this.isMyMessage(message)
    ) {
      return;
    }

    this.actionError.set('');

    this.messages.update(messages =>

      messages.map(item => {

        if (
          item.clientMessageId ===
            message.clientMessageId &&
          item.senderId === this.currentUserId()
        ) {

          return {

            ...item,

            sending: true,

            failed: false

          };

        }

        return item;

      })

    );

    await this.submitMessage(message);

  }

  // Load previous messages

  async loadOlderMessages(): Promise<void> {

    const cursor = this.nextCursor();

    if (
      !this.hasMore() ||
      !cursor ||
      this.loadingOlder()
    ) {
      return;
    }

    this.loadingOlder.set(true);

    try {

      const response =
        await this.chatService.getChatHistory(
          this.matchId,
          cursor,
          30
        );

      if (this.destroyed) {
        return;
      }

      const container =
        this.messagesContainer?.nativeElement;

      const oldHeight =
        container?.scrollHeight ?? 0;

      const oldScrollTop =
        container?.scrollTop ?? 0;

      this.mergeMessages(response.messages);

      this.hasMore.set(response.hasMore);

      this.nextCursor.set(response.nextCursor);

      // Maintain scroll position

      requestAnimationFrame(() => {

        if (container && !this.destroyed) {

          container.scrollTop =
            oldScrollTop +
            container.scrollHeight -
            oldHeight;

        }

      });

    } catch (error: unknown) {

      if (
        error instanceof HttpErrorResponse &&
        error.status === 401
      ) {

        await this.handleError(error);

      } else {

        this.actionError.set(
          'Unable to load older messages.'
        );

      }

    } finally {

      this.loadingOlder.set(false);

    }

  }

  // Mark incoming messages as read

  async markMessagesAsRead(): Promise<void> {

    if (
      this.markingAsRead ||
      this.destroyed ||
      !this.initialized ||
      document.visibilityState !== 'visible' ||
      !this.isNearBottom()
    ) {
      return;
    }

    const unreadMessages =
      this.messages().filter(message =>

        message.senderId !== this.currentUserId() &&
        !message.readAt

      );

    if (!unreadMessages.length) {
      return;
    }

    this.markingAsRead = true;

    try {

      const unreadIds = new Set(
        unreadMessages.map(message => message.id)
      );

      const response =
        await this.chatService.markMessagesAsRead(
          this.matchId
        );

      if (
        response.success &&
        response.readAt
      ) {

        const readAt = response.readAt;

        this.messages.update(messages =>

          messages.map(message => {

            if (unreadIds.has(message.id)) {

              return {
                ...message,
                readAt
              };

            }

            return message;

          })

        );

      }

    } catch (error: unknown) {

      if (
        error instanceof HttpErrorResponse &&
        error.status === 401
      ) {

        await this.handleError(error);

      }

    } finally {

      this.markingAsRead = false;

    }

  }

  // Identify outgoing messages

  isMyMessage(message: ChatMessage): boolean {

    return (
      message.senderId === this.currentUserId()
    );

  }

  // Check whether user is near latest message

  private isNearBottom(): boolean {

    const container =
      this.messagesContainer?.nativeElement;

    if (!container) {
      return true;
    }

    const distance =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight;

    return distance < 100;

  }

  // Detect scrolling

  onMessagesScroll(): void {

    if (this.isNearBottom()) {

      void this.markMessagesAsRead();

    }

  }

  // Scroll to latest message

  scrollToBottom(): void {

    requestAnimationFrame(() => {

      if (this.destroyed) {
        return;
      }

      const container =
        this.messagesContainer?.nativeElement;

      if (container) {

        container.scrollTop =
          container.scrollHeight;

        void this.markMessagesAsRead();

      }

    });

  }

  // Display readable message time

  formatTime(value: string): string {

    return new Date(value).toLocaleTimeString(
      'en-IN',
      {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      }
    );

  }

  // Show date separator between messages

  shouldShowDate(index: number): boolean {

    if (index === 0) {
      return true;
    }

    const current = this.messages()[index];

    const previous = this.messages()[index - 1];

    return (

      new Date(current.createdAt).toDateString()
      !==
      new Date(previous.createdAt).toDateString()

    );

  }

  // Format date separator

  formatDate(value: string): string {

    const date = new Date(value);

    const today = new Date();

    const yesterday = new Date();

    yesterday.setDate(today.getDate() - 1);

    if (
      date.toDateString() === today.toDateString()
    ) {

      return 'Today';

    }

    if (
      date.toDateString() ===
      yesterday.toDateString()
    ) {

      return 'Yesterday';

    }

    return date.toLocaleDateString(
      'en-IN',
      {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }
    );

  }

  // Generate default profile initials

  getInitials(fullName: string): string {

    return fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(name => name.charAt(0))
      .join('')
      .toUpperCase();

  }

  // Send message using Enter key

  onKeyDown(event: KeyboardEvent): void {

    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.isComposing
    ) {

      event.preventDefault();

      void this.sendMessage();

    }

  }

  // Return to conversations

  async goBack(): Promise<void> {

    await this.router.navigate(['/chats']);

  }

  // Handle authentication and API errors

  private async handleError(
    error: unknown
  ): Promise<void> {

    if (error instanceof HttpErrorResponse) {

      if (error.status === 401) {

        this.chatSocketService.disconnect();

        await this.router.navigate(
          ['/login'],
          { replaceUrl: true }
        );

        return;

      }

      if (
        error.status === 403 ||
        error.status === 404
      ) {

        this.errorMessage.set(
          'This conversation is unavailable.'
        );

        return;

      }

    }

    this.errorMessage.set(
      'Unable to load messages. Please try again.'
    );

  }

  // Cleanup when leaving chat room

  ngOnDestroy(): void {

    this.destroyed = true;

    this.subscriptions.unsubscribe();

    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange
    );

    this.chatSocketService.disconnect();

  }

}