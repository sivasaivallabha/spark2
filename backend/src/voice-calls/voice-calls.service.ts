import {
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { ProfilesService } from '../profiles/profiles.service.js';

@Injectable()
export class VoiceCallsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly profilesService: ProfilesService
    ) { }

    async startCall(token: string, matchId: string) {
        const user = await this.profilesService.verifyUser(token);
        const now = new Date();
        const ringingCutoff = new Date(now.getTime() - 45_000);

        try {
            return await this.prisma.$transaction(async tx => {
                const match = await tx.match.findFirst({
                    where: {
                        id: matchId,
                        isActive: true,
                        OR: [{ userOneId: user.id }, { userTwoId: user.id }]
                    },
                    select: {
                        userOneId: true,
                        userTwoId: true,
                        userOne: { select: { isActive: true } },
                        userTwo: { select: { isActive: true } }
                    }
                });

                if (!match) {
                    throw new NotFoundException('Active match not found');
                }

                if (!match.userOne.isActive || !match.userTwo.isActive) {
                    throw new ForbiddenException('This match is unavailable for calls');
                }

                const recipientId =
                    match.userOneId === user.id ? match.userTwoId : match.userOneId;
                const participantIds = [user.id, recipientId];
                const participants = [
                    { callerId: { in: participantIds } },
                    { recipientId: { in: participantIds } }
                ];

                await tx.voiceCall.updateMany({
                    where: {
                        status: 'RINGING',
                        createdAt: { lte: ringingCutoff },
                        OR: participants
                    },
                    data: { status: 'MISSED', endedAt: now }
                });

                const activeCall = await tx.voiceCall.findFirst({
                    where: {
                        status: { in: ['RINGING', 'ACCEPTED', 'CONNECTED'] },
                        OR: participants
                    }
                });

                if (activeCall) {
                    if (
                        activeCall.status === 'RINGING' &&
                        activeCall.matchId === matchId &&
                        activeCall.callerId === user.id
                    ) {
                        return { call: activeCall, isNew: false };
                    }

                    throw new ConflictException(
                        'One of the participants already has an active call'
                    );
                }

                const call = await tx.voiceCall.create({
                    data: {
                        matchId,
                        callerId: user.id,
                        recipientId
                    }
                });

                return { call, isNew: true };
            }, { isolationLevel: 'Serializable' });
        } catch (error: unknown) {
            if (error instanceof Error && 'code' in error && error.code === 'P2034') {
                throw new ConflictException('Call state changed. Please try again.');
            }

            throw error;
        }
    }

    async respondToCall(
        token: string,
        callId: string,
        decision: 'ACCEPTED' | 'DECLINED'
    ) {
        const user = await this.profilesService.verifyUser(token);
        const now = new Date();
        const ringingCutoff = new Date(now.getTime() - 45_000);

        return this.prisma.$transaction(async tx => {
            const call = await tx.voiceCall.findFirst({
                where: { id: callId, recipientId: user.id },
                select: { id: true }
            });

            if (!call) {
                throw new NotFoundException('Incoming call not found');
            }

            const result = await tx.voiceCall.updateMany({
                where: {
                    id: callId,
                    recipientId: user.id,
                    status: 'RINGING',
                    createdAt: { gt: ringingCutoff },
                    match: {
                        isActive: true,
                        userOne: { isActive: true },
                        userTwo: { isActive: true }
                    }
                },
                data: decision === 'ACCEPTED'
                    ? { status: 'ACCEPTED', acceptedAt: now }
                    : { status: 'DECLINED', endedAt: now }
            });

            if (result.count === 0) {
                throw new ConflictException('This call is no longer available to answer');
            }

            return tx.voiceCall.findUniqueOrThrow({ where: { id: callId } });
        });
    }

    async endCall(token: string, callId: string) {
  const user = await this.profilesService.verifyUser(token);

  return this.prisma.$transaction(async tx => {
    const call = await tx.voiceCall.findFirst({
      where: {
        id: callId,
        OR: [{ callerId: user.id }, { recipientId: user.id }]
      }
    });

    if (!call) {
      throw new NotFoundException('Call not found');
    }

    if (call.status === 'CANCELED' || call.status === 'ENDED') {
      return call;
    }

    if (call.status === 'RINGING' && call.callerId !== user.id) {
      throw new ForbiddenException('Use Decline to reject an incoming call');
    }

    if (
      call.status !== 'RINGING' &&
      call.status !== 'ACCEPTED' &&
      call.status !== 'CONNECTED'
    ) {
      throw new ConflictException('This call is no longer active');
    }

    const result = await tx.voiceCall.updateMany({
      where: { id: callId, status: call.status },
      data: {
        status: call.status === 'RINGING' ? 'CANCELED' : 'ENDED',
        endedAt: new Date()
      }
    });

    if (result.count === 0) {
      throw new ConflictException('Call status changed. Please try again.');
    }

    return tx.voiceCall.findUniqueOrThrow({ where: { id: callId } });
  });
}
}