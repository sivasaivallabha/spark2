import { HttpClient } from '@angular/common/http';
import { effect, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { ChatSocketService, VoiceSignal } from './chat-socket.service';

interface AudioSession {
  id: string;
  peer: RTCPeerConnection;
  player: HTMLAudioElement;
  microphone?: MediaStream;
  remoteCandidates: RTCIceCandidateInit[];
  localCandidates: RTCIceCandidateInit[];
  descriptionSent: boolean;
  queue: Promise<void>;
  releaseSocket: () => void;
  timeout?: ReturnType<typeof setTimeout>;
}

@Injectable({ providedIn: 'root' })
export class VoiceAudioService {
  private readonly socket = inject(ChatSocketService);
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);

  private session?: AudioSession;

  readonly callId = signal<string | null>(null);
  readonly notice = signal('');
  readonly playbackBlocked = signal(false);
  readonly ending = signal(false);

  constructor() {
    effect(() => {
      if (this.auth.authReady() && !this.auth.currentUser()) {
        const session = this.session;

        if (session) {
          this.close(session.id);
        }
      }
    });

    this.socket.voiceSignal$.subscribe(signal => {
      const session = this.session;

      if (!session || signal.callId !== session.id) {
        return;
      }

      session.queue = session.queue
        .then(() => this.receive(session, signal))
        .catch(() => this.fail(session, 'Unable to set up call audio.'));
    });

    this.socket.voiceCallStatus$.subscribe(event => {
      if (event.callId === this.session?.id && event.status !== 'ACCEPTED') {
        this.close(event.callId);
      }
    });

    this.socket.voiceSocketClosed$.subscribe(() => {
      const session = this.session;

      if (session) {
        this.fail(session, 'Call connection lost.');
      }
    });
  }

  async prepare(id: string): Promise<void> {
    if (this.session) {
      throw new Error('A call is already in progress');
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone is unavailable');
    }

    const peer = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    const session: AudioSession = {
      id,
      peer,
      player: new Audio(),
      remoteCandidates: [],
      localCandidates: [],
      descriptionSent: false,
      queue: Promise.resolve(),
      releaseSocket: this.socket.acquireConnection()
    };

    this.session = session;
    this.callId.set(id);
    this.notice.set('Connecting audio…');
    this.playbackBlocked.set(false);

    peer.ontrack = ({ track, streams }) => {
      if (this.session !== session) {
        return;
      }

      session.player.srcObject = streams[0] ?? new MediaStream([track]);
      void this.playAudio();
    };

    peer.onicecandidate = ({ candidate }) => {
      if (!candidate || this.session !== session) {
        return;
      }

      const data = candidate.toJSON();

      if (!session.descriptionSent) {
        session.localCandidates.push(data);
        return;
      }

      void this.send(session, 'ice', data).catch(() => {
        this.fail(session, 'Unable to exchange call connection details.');
      });
    };

    peer.onconnectionstatechange = () => {
      if (this.session !== session) {
        return;
      }

      if (peer.connectionState === 'connected') {
        clearTimeout(session.timeout);
        this.notice.set('Voice call connected');
      } else if (peer.connectionState === 'failed') {
        this.fail(session, 'Unable to connect call audio.');
      }
    };

    session.timeout = setTimeout(() => {
      this.fail(session, 'Call audio setup timed out.');
    }, 45_000);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      if (this.session !== session) {
        stream.getTracks().forEach(track => track.stop());
        throw new Error('Call closed');
      }

      session.microphone = stream;
      stream.getAudioTracks().forEach(track => peer.addTrack(track, stream));
    } catch (error: unknown) {
      this.close(id);
      throw error;
    }
  }

  async startCaller(id: string): Promise<void> {
    try {
      await this.prepare(id);

      const session = this.session;

      if (!session || session.id !== id) {
        return;
      }

      await session.peer.setLocalDescription(await session.peer.createOffer());
      await this.sendDescription(session, 'offer');
    } catch {
      this.close(id);
      this.notice.set('Couldn’t start audio. Check microphone permission.');
      await this.end(id);
    }
  }

  async playAudio(): Promise<void> {
    const session = this.session;

    if (!session) {
      return;
    }

    try {
      await session.player.play();

      if (this.session === session) {
        this.playbackBlocked.set(false);
      }
    } catch {
      if (this.session === session) {
        this.playbackBlocked.set(true);
      }
    }
  }

  async end(id: string): Promise<void> {
    if (this.ending()) {
      return;
    }

    this.ending.set(true);
    this.close(id);

    try {
      const token = await this.auth.getAccessToken();

      if (!token) {
        throw new Error('Authentication required');
      }

      await firstValueFrom(
        this.http.patch(
          `${environment.apiUrl}/voice-calls/${encodeURIComponent(id)}/end`,
          {},
          { headers: { Authorization: `Bearer ${token}` } }
        )
      );
    } catch {
      this.notice.set('Call closed here. The server couldn’t confirm it ended.');
    } finally {
      this.ending.set(false);
    }
  }

  close(id: string): void {
    const session = this.session;

    if (!session || session.id !== id) {
      return;
    }

    this.session = undefined;
    clearTimeout(session.timeout);
    session.peer.close();
    session.microphone?.getTracks().forEach(track => track.stop());
    session.player.pause();
    session.player.srcObject = null;
    this.callId.set(null);
    this.playbackBlocked.set(false);
    session.releaseSocket();
  }

  private fail(session: AudioSession, message: string): void {
    if (this.session !== session) {
      return;
    }

    this.notice.set(message);
    void this.end(session.id);
  }

  private async receive(session: AudioSession, signal: VoiceSignal): Promise<void> {
    if (this.session !== session) {
      return;
    }

    const { peer } = session;

    if (signal.kind === 'ice') {
      const candidate = JSON.parse(signal.data) as RTCIceCandidateInit;

      if (peer.remoteDescription) {
        await peer.addIceCandidate(candidate);
      } else if (session.remoteCandidates.length < 128) {
        session.remoteCandidates.push(candidate);
      }

      return;
    }

    const description = JSON.parse(signal.data) as RTCSessionDescriptionInit;

    if (description.type !== signal.kind) {
      throw new Error('Invalid call description type');
    }

    await peer.setRemoteDescription(description);

    for (const candidate of session.remoteCandidates.splice(0)) {
      await peer.addIceCandidate(candidate);
    }

    if (signal.kind === 'offer') {
      await peer.setLocalDescription(await peer.createAnswer());
      await this.sendDescription(session, 'answer');
    }
  }

  private async sendDescription(
    session: AudioSession,
    kind: 'offer' | 'answer'
  ): Promise<void> {
    await this.send(session, kind, session.peer.localDescription);
    session.descriptionSent = true;

    for (const candidate of session.localCandidates.splice(0)) {
      await this.send(session, 'ice', candidate);
    }
  }

  private send(
    session: AudioSession,
    kind: VoiceSignal['kind'],
    value: unknown
  ): Promise<void> {
    if (this.session !== session) {
      return Promise.reject(new Error('Call closed'));
    }

    return this.socket.sendVoiceSignal({
      callId: session.id,
      kind,
      data: JSON.stringify(value)
    });
  }
}