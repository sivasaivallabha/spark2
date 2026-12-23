import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  inject,
  signal
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { merge, Subscription } from 'rxjs';

import { ChatService } from '../../services/chat.service';
import { ChatSocketService } from '../../services/chat-socket.service';

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './bottom-nav.component.html',
  styleUrl: './bottom-nav.component.css'
})
export class BottomNavComponent implements OnInit, OnDestroy {
  private readonly chatService = inject(ChatService);
  private readonly chatSocket = inject(ChatSocketService);
  private readonly subscriptions = new Subscription();

  private releaseConnection?: () => void;
  private destroyed = false;
  private refreshing = false;
  private refreshPending = false;

  readonly unreadCount = signal(0);

  ngOnInit(): void {
    this.subscriptions.add(
      merge(
        this.chatSocket.connection$,
        this.chatSocket.newMessage$,
        this.chatSocket.messagesRead$
      ).subscribe(() => void this.refreshUnreadCount())
    );

    this.releaseConnection = this.chatSocket.acquireConnection();
    void this.refreshUnreadCount();
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (document.visibilityState === 'visible') {
      void this.refreshUnreadCount();
    }
  }

  private async refreshUnreadCount(): Promise<void> {
    if (this.destroyed) {
      return;
    }

    if (this.refreshing) {
      this.refreshPending = true;
      return;
    }

    this.refreshing = true;

    try {
      const response = await this.chatService.getUnreadCount();

      if (!this.destroyed && response.success) {
        this.unreadCount.set(response.totalUnread);
      }
    } catch {
      // Keep the last count if the request temporarily fails.
    } finally {
      this.refreshing = false;

      if (this.refreshPending && !this.destroyed) {
        this.refreshPending = false;
        void this.refreshUnreadCount();
      }
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.subscriptions.unsubscribe();
    this.releaseConnection?.();
  }
}