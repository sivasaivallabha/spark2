import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  computed
} from '@angular/core';

import { CommonModule } from '@angular/common';

import {
  Router,
  RouterLink
} from '@angular/router';

import {
  HttpErrorResponse
} from '@angular/common/http';

import { Subscription } from 'rxjs';

import {
  ChatService,
  Conversation
} from '../../services/chat.service';

import {
  ChatSocketService
} from '../../services/chat-socket.service';

@Component({
  selector: 'app-chats',
  standalone: true,

  imports: [
    CommonModule,
    RouterLink
  ],

  templateUrl: './chats.component.html',
  styleUrl: './chats.component.css'
})
export class ChatsComponent
  implements OnInit, OnDestroy {

  private releaseConnection?: () => void;

  private chatService = inject(ChatService);

  private chatSocketService =
    inject(ChatSocketService);

  private router = inject(Router);

  private subscriptions = new Subscription();

  private destroyed = false;

  private requestInProgress = false;

  private refreshPending = false;

  // Conversation data

  conversations = signal<Conversation[]>([]);

  currentUserId = signal('');

  totalUnread = signal(0);

  // UI states

  loading = signal(true);

  refreshing = signal(false);

  errorMessage = signal('');

  searchText = signal('');

  selectedMatchId = signal('');

  // Track images that failed to load

  failedImages = signal<Set<string>>(new Set());

  // Socket connection status

  connected = this.chatSocketService.connected;

  // Filter conversations based on search

  filteredConversations = computed(() => {

    const search =
      this.searchText().trim().toLowerCase();

    if (!search) {
      return this.conversations();
    }

    return this.conversations().filter(
      conversation => {

        const name =
          conversation.profile.fullName
            .toLowerCase();

        const username =
          conversation.profile.username
            .toLowerCase();

        return (
          name.includes(search) ||
          username.includes(search)
        );

      }
    );

  });

  // Initialize page

  ngOnInit(): void {

    this.registerSocketEvents();

    this.releaseConnection = this.chatSocketService.acquireConnection();

    void this.loadConversations();

    document.addEventListener(
      'visibilitychange',
      this.handleVisibilityChange
    );

  }

  // Refresh when returning to the app

  private handleVisibilityChange = (): void => {

    if (document.visibilityState === 'visible') {

      this.chatSocketService.connect();

      void this.loadConversations(true);

    }

  };

  // Listen for real-time updates

  private registerSocketEvents(): void {

    // New incoming or outgoing message

    this.subscriptions.add(

      this.chatSocketService.newMessage$
        .subscribe(() => {

          void this.loadConversations(true);

        })

    );

    // Message read notification

    this.subscriptions.add(

      this.chatSocketService.messagesRead$
        .subscribe(() => {

          void this.loadConversations(true);

        })

    );

    // Refresh after socket reconnects

    this.subscriptions.add(

      this.chatSocketService.connection$
        .subscribe(() => {

          void this.loadConversations(true);

        })

    );

  }

  // Retrieve conversations from backend

  async loadConversations(
    silent: boolean = false
  ): Promise<void> {

    if (this.destroyed) {
      return;
    }

    if (this.requestInProgress) {

      this.refreshPending = true;

      return;

    }

    this.requestInProgress = true;

    if (!silent && !this.conversations().length) {

      this.loading.set(true);

    }

    this.refreshing.set(true);

    this.errorMessage.set('');

    try {

      const response =
        await this.chatService.getConversations();

      if (this.destroyed) {
        return;
      }

      if (!response.success) {

        this.errorMessage.set(
          'Unable to load conversations.'
        );

        return;

      }

      this.currentUserId.set(
        response.currentUserId
      );

      this.totalUnread.set(
        response.totalUnread
      );

      // Sort recent conversations first

      const sortedConversations =
        [...response.conversations].sort(
          (a, b) => {

            return (
              new Date(b.lastActivity).getTime() -
              new Date(a.lastActivity).getTime()
            );

          }
        );

      this.conversations.set(
        sortedConversations
      );

    } catch (error: unknown) {

      if (this.destroyed) {
        return;
      }

      if (
        error instanceof HttpErrorResponse &&
        error.status === 401
      ) {

        this.chatSocketService.disconnect();

        await this.router.navigate(
          ['/login'],
          { replaceUrl: true }
        );

        return;

      }

      this.errorMessage.set(
        'Unable to load conversations. Please try again.'
      );

    } finally {

      this.requestInProgress = false;

      this.loading.set(false);

      this.refreshing.set(false);

      if (this.refreshPending && !this.destroyed) {

        this.refreshPending = false;

        void this.loadConversations(true);

      }

    }

  }

  // Search conversations

  onSearch(event: Event): void {

    const input =
      event.target as HTMLInputElement;

    this.searchText.set(input.value);

  }

  // Clear search

  clearSearch(): void {

    this.searchText.set('');

  }

  // Display last message preview

  getMessagePreview(
    conversation: Conversation
  ): string {

    const message = conversation.lastMessage;

    if (!message) {

      return 'You matched! Say hello 👋';

    }

    const prefix =
      message.senderId === this.currentUserId()
        ? 'You: '
        : '';

    return prefix + message.content;

  }

  // Convert message time into readable format

  formatMessageTime(value: string): string {

    const date = new Date(value);

    const today = new Date();

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    const yesterday = new Date(today);

    yesterday.setDate(today.getDate() - 1);

    // Today's message

    if (
      date.toDateString() === today.toDateString()
    ) {

      return date.toLocaleTimeString(
        'en-IN',
        {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        }
      );

    }

    // Yesterday's message

    if (
      date.toDateString() ===
      yesterday.toDateString()
    ) {

      return 'Yesterday';

    }

    // Older messages

    return date.toLocaleDateString(
      'en-IN',
      {
        day: 'numeric',
        month: 'short',
        ...(date.getFullYear() !== today.getFullYear()
          ? { year: 'numeric' as const }
          : {})
      }
    );

  }

  // Generate default avatar initials

  getInitials(fullName: string): string {

    return fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(name => name.charAt(0))
      .join('')
      .toUpperCase();

  }

  // Handle broken or expired profile images

  onImageError(imageUrl: string): void {

    this.failedImages.update(images => {

      const updatedImages = new Set(images);

      updatedImages.add(imageUrl);

      return updatedImages;

    });

  }

  // Open individual conversation
  // Navigation will be added in Step 95

  // Open individual chat room

async openChat(
  conversation: Conversation
): Promise<void> {

  if (!conversation.matchId) {
    return;
  }

  await this.router.navigate([
    '/chat-room',
    conversation.matchId
  ]);

}

  // Cleanup subscriptions

  ngOnDestroy(): void {

    this.destroyed = true;

    this.subscriptions.unsubscribe();

    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange
    );

    this.releaseConnection?.();

  }

}