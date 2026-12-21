import { Injectable, inject } from '@angular/core';

import {
  HttpClient,
  HttpHeaders,
  HttpParams
} from '@angular/common/http';

import { firstValueFrom } from 'rxjs';

import { AuthService } from './auth.service';

import { environment }
  from '../../environments/environment';

// Individual chat message

export interface ChatMessage {
  id: string;
  matchId: string;
  senderId: string;
  clientMessageId: string;
  content: string;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// Chat user details

export interface ChatProfile {
  id: string;
  fullName: string;
  username: string;
  profileImage: string | null;
}

// Individual conversation

export interface Conversation {
  matchId: string;
  matchedAt: string;
  profile: ChatProfile;
  lastMessage: ChatMessage | null;
  unreadCount: number;
  lastActivity: string;
}

// Send message response

export interface SendMessageResponse {
  success: boolean;
  message: string;
  isDuplicate: boolean;
  receiverId: string;
  data: ChatMessage;
}

// Chat history response

export interface ChatHistoryResponse {
  success: boolean;
  matchId: string;
  currentUserId: string;
  totalReturned: number;
  hasMore: boolean;
  nextCursor: string | null;
  messages: ChatMessage[];
}

// Conversations response

export interface ConversationsResponse {
  success: boolean;
  currentUserId: string;
  totalConversations: number;
  totalUnread: number;
  conversations: Conversation[];
}

// Read message response

export interface ReadMessageResponse {
  success: boolean;
  message: string;
  matchId: string;
  readerId: string;
  otherUserId: string;
  updatedCount: number;
  readAt: string | null;
}

// Unread message count response

export interface UnreadCountResponse {
  success: boolean;
  totalUnread: number;
}

@Injectable({
  providedIn: 'root'
})
export class ChatService {

  private http = inject(HttpClient);

  private authService = inject(AuthService);

  private apiUrl = `${environment.apiUrl}/chat`;

  // Prepare authentication headers

  private async getHeaders(): Promise<HttpHeaders> {

    const token =
      await this.authService.getAccessToken();

    if (!token) {
      throw new Error('Authentication required');
    }

    return new HttpHeaders({
      Authorization: `Bearer ${token}`
    });

  }

  // Generate a unique message ID

  generateMessageId(): string {

    return crypto.randomUUID();

  }

  // Send message to a matched user

  async sendMessage(
    matchId: string,
    content: string,
    clientMessageId: string
  ): Promise<SendMessageResponse> {

    const trimmedContent = content.trim();

    if (!trimmedContent) {
      throw new Error('Message cannot be empty');
    }

    if (trimmedContent.length > 2000) {
      throw new Error(
        'Message cannot exceed 2000 characters'
      );
    }

    const headers = await this.getHeaders();

    return firstValueFrom(
      this.http.post<SendMessageResponse>(
        `${this.apiUrl}/send`,
        {
          matchId,
          clientMessageId,
          content: trimmedContent
        },
        { headers }
      )
    );

  }

  // Retrieve messages with pagination

  async getChatHistory(
    matchId: string,
    cursor?: string | null,
    limit: number = 30
  ): Promise<ChatHistoryResponse> {

    const headers = await this.getHeaders();

    let params = new HttpParams()
      .set('matchId', matchId)
      .set('limit', limit.toString());

    if (cursor) {

      params = params.set('cursor', cursor);

    }

    return firstValueFrom(
      this.http.get<ChatHistoryResponse>(
        `${this.apiUrl}/history`,
        {
          headers,
          params
        }
      )
    );

  }

  // Retrieve all conversations

  async getConversations():
    Promise<ConversationsResponse> {

    const headers = await this.getHeaders();

    return firstValueFrom(
      this.http.get<ConversationsResponse>(
        `${this.apiUrl}/conversations`,
        { headers }
      )
    );

  }

  // Mark incoming messages as read

  async markMessagesAsRead(
    matchId: string
  ): Promise<ReadMessageResponse> {

    const headers = await this.getHeaders();

    return firstValueFrom(
      this.http.patch<ReadMessageResponse>(
        `${this.apiUrl}/read`,
        {
          matchId
        },
        { headers }
      )
    );

  }

  // Retrieve total unread message count

  async getUnreadCount():
    Promise<UnreadCountResponse> {

    const headers = await this.getHeaders();

    return firstValueFrom(
      this.http.get<UnreadCountResponse>(
        `${this.apiUrl}/unread-count`,
        { headers }
      )
    );

  }

}