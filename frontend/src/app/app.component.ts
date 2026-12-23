import {
  Component,
  inject,
  signal
} from '@angular/core';

import {
  Router,
  RouterOutlet
} from '@angular/router';

import { BottomNavComponent }
  from './components/bottom-nav/bottom-nav.component';

  import { ChatSocketService } from './services/chat-socket.service';

  import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

import { AuthService } from './services/auth.service';
import { VoiceAudioService } from './services/voice-audio.service';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-root',
  standalone: true,

  imports: [
    RouterOutlet,
    BottomNavComponent,
  ],

  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {

  private router = inject(Router);
  private readonly chatSocket = inject(ChatSocketService);
  private readonly authService = inject(AuthService);
  private readonly http = inject(HttpClient);

  readonly voiceAudio = inject(VoiceAudioService);
  readonly incomingVoiceCall = this.chatSocket.incomingVoiceCall;
  readonly answeringCall = signal(false);
  readonly callFeedback = signal('');

  async respondToIncomingCall(
    callId: string,
    action: 'accept' | 'decline'
  ): Promise<void> {
    if (this.answeringCall() || this.incomingVoiceCall()?.callId !== callId) {
      return;
    }

    this.answeringCall.set(true);
    this.callFeedback.set('');

    try {
      const token = await this.authService.getAccessToken();

      if (!token) {
        this.chatSocket.dismissIncomingVoiceCall(callId);
        this.callFeedback.set('Sign in again to answer calls.');
        return;
      }

      if (action === 'accept') {
        await this.voiceAudio.prepare(callId);

        if (this.incomingVoiceCall()?.callId !== callId) {
          this.voiceAudio.close(callId);
          return;
        }
      }

      await firstValueFrom(
        this.http.patch<{ success: true }>(
          `${environment.apiUrl}/voice-calls/${encodeURIComponent(callId)}/${action}`,
          {},
          { headers: { Authorization: `Bearer ${token}` } }
        )
      );

      this.chatSocket.dismissIncomingVoiceCall(callId);
      this.callFeedback.set(action === 'decline' ? 'Call declined.' : '');
    } catch (error: unknown) {
      this.voiceAudio.close(callId);
      if (
        error instanceof HttpErrorResponse &&
        (error.status === 404 || error.status === 409)
      ) {
        this.chatSocket.dismissIncomingVoiceCall(callId);
        this.callFeedback.set('This call is no longer available to answer.');
      } else {
        this.callFeedback.set(
          action === 'accept'
            ? 'Couldn’t answer the call. Check microphone permission and try again.'
            : 'Couldn’t decline the call. Try again.'
        );
      }
    } finally {
      this.answeringCall.set(false);
    }
  }

  // Show navigation only on application pages

  get showBottomNav(): boolean {

    const currentPath =
      this.router.url.split(/[?#]/)[0];

    const allowedPages = [
      '/home',
      '/discover',
      '/matches',
      '/chats',
      '/profile',
      '/settings'
    ];

    return allowedPages.includes(currentPath);

  }

}