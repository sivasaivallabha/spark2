import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException
} from '@nestjs/common';

import { PrismaService }
  from '../prisma/prisma.service.js';

import { ProfilesService }
  from '../profiles/profiles.service.js';

import type { Prisma }
  from '../generated/prisma/client.js';

import { MessageHistoryDto }
  from './dto/message-history.dto.js';

import { SendMessageDto }
  from './dto/send-message.dto.js';

@Injectable()
export class ChatService {

  constructor(
    private readonly prisma: PrismaService,
    private readonly profilesService: ProfilesService
  ) {}

  // Verify authenticated user

  async verifyChatUser(token: string) {

    const user =
      await this.profilesService.verifyUser(token);

    const profile =
      await this.prisma.profile.findUnique({

        where: {
          id: user.id
        },

        select: {
          id: true,
          fullName: true,
          isActive: true,
          dateOfBirth: true
        }

      });

    if (!profile || !profile.isActive) {

      throw new ForbiddenException(
        'Your account is unavailable'
      );

    }

    const age =
      this.profilesService.calculateAge(
        profile.dateOfBirth
      );

    if (age < 18) {

      throw new ForbiddenException(
        'You must be at least 18 years old'
      );

    }

    return profile;

  }

  // Verify active match membership

  private async requireActiveMatch(
    db: Prisma.TransactionClient,
    userId: string,
    matchId: string
  ) {

    const match = await db.match.findFirst({

      where: {

        id: matchId,

        isActive: true,

        OR: [

          { userOneId: userId },

          { userTwoId: userId }

        ],

        userOne: {
          isActive: true
        },

        userTwo: {
          isActive: true
        }

      },

      select: {

        id: true,

        userOneId: true,

        userTwoId: true,

        userOne: {
          select: {
            dateOfBirth: true
          }
        },

        userTwo: {
          select: {
            dateOfBirth: true
          }
        }

      }

    });

    if (!match) {

      throw new ForbiddenException(
        'You cannot access this conversation'
      );

    }

    const firstAge =
      this.profilesService.calculateAge(
        match.userOne.dateOfBirth
      );

    const secondAge =
      this.profilesService.calculateAge(
        match.userTwo.dateOfBirth
      );

    if (firstAge < 18 || secondAge < 18) {

      throw new ForbiddenException(
        'Conversation unavailable'
      );

    }

    const receiverId =
      match.userOneId === userId
        ? match.userTwoId
        : match.userOneId;

    return {
      matchId: match.id,
      senderId: userId,
      receiverId
    };

  }

  // Verify access before joining a chat room

  async verifyConversation(
    token: string,
    matchId: string
  ) {

    const user = await this.verifyChatUser(token);

    return this.prisma.$transaction(async (tx) => {

      return this.requireActiveMatch(
        tx,
        user.id,
        matchId
      );

    });

  }

  // Send a message

  async sendMessage(
    token: string,
    dto: SendMessageDto
  ) {

    const user = await this.verifyChatUser(token);

    const content = dto.content.trim();

    if (!content || Array.from(content).length > 2000) {

      throw new BadRequestException(
        'Message must contain 1 to 2000 characters'
      );

    }

    const matchId = dto.matchId.toLowerCase();

    const clientMessageId =
      dto.clientMessageId.toLowerCase();

    return this.prisma.$transaction(async (tx) => {

      // Lock the active match during message creation

      await tx.$queryRaw`
        SELECT id
        FROM public.matches
        WHERE id = ${matchId}::uuid
          AND "isActive" = true
          AND (
            "userOneId" = ${user.id}::uuid
            OR "userTwoId" = ${user.id}::uuid
          )
        FOR UPDATE
      `;

      const conversation =
        await this.requireActiveMatch(
          tx,
          user.id,
          matchId
        );

      // Save message and safely handle retries

      const inserted = await tx.message.createMany({

        data: [

          {
            matchId,
            senderId: user.id,
            clientMessageId,
            content
          }

        ],

        skipDuplicates: true

      });

      // Retrieve the stored message

      const message =
        await tx.message.findUniqueOrThrow({

          where: {

            senderId_clientMessageId: {
              senderId: user.id,
              clientMessageId
            }

          }

        });

      // Prevent reuse of the same ID
      // for a different message

      if (
        message.matchId !== matchId ||
        message.content !== content
      ) {

        throw new ConflictException(
          'Client message ID already used'
        );

      }

      return {

        success: true,

        message: 'Message saved successfully',

        isDuplicate: inserted.count === 0,

        receiverId: conversation.receiverId,

        data: message

      };

    });

  }

  // Retrieve message history

  async getMessageHistory(
    token: string,
    dto: MessageHistoryDto
  ) {

    const user = await this.verifyChatUser(token);

    const limit = dto.limit ?? 30;

    return this.prisma.$transaction(async (tx) => {

      await this.requireActiveMatch(
        tx,
        user.id,
        dto.matchId
      );

      // Ensure cursor belongs to this conversation

      if (dto.cursor) {

        const cursorMessage =
          await tx.message.findFirst({

            where: {
              id: dto.cursor,
              matchId: dto.matchId
            },

            select: {
              id: true
            }

          });

        if (!cursorMessage) {

          throw new BadRequestException(
            'Invalid message cursor'
          );

        }

      }

      const messages = await tx.message.findMany({

        where: {
          matchId: dto.matchId
        },

        orderBy: [

          { createdAt: 'desc' },

          { id: 'desc' }

        ],

        take: limit + 1,

        ...(dto.cursor
          ? {
              cursor: {
                id: dto.cursor
              },
              skip: 1
            }
          : {})

      });

      const hasMore = messages.length > limit;

      if (hasMore) {
        messages.pop();
      }

      const nextCursor = hasMore

        ? messages[messages.length - 1]?.id ?? null

        : null;

      // Display messages from oldest to newest

      messages.reverse();

      return {

        success: true,

        matchId: dto.matchId,

        currentUserId: user.id,

        totalReturned: messages.length,

        hasMore,

        nextCursor,

        messages

      };

    });

  }

  // Retrieve all conversations

  async getConversations(token: string) {

    const user = await this.verifyChatUser(token);

    const profileFields = {

      id: true,

      fullName: true,

      username: true,

      profileImage: true,

      dateOfBirth: true

    } as const;

    const matches = await this.prisma.match.findMany({

      where: {

        isActive: true,

        OR: [

          { userOneId: user.id },

          { userTwoId: user.id }

        ],

        userOne: {
          isActive: true
        },

        userTwo: {
          isActive: true
        }

      },

      select: {

        id: true,

        createdAt: true,

        userOneId: true,

        userOne: {
          select: profileFields
        },

        userTwo: {
          select: profileFields
        },

        // Retrieve latest message

        messages: {

          orderBy: [

            { createdAt: 'desc' },

            { id: 'desc' }

          ],

          take: 1

        },

        // Count incoming unread messages

        _count: {

          select: {

            messages: {

              where: {

                senderId: {
                  not: user.id
                },

                readAt: null

              }

            }

          }

        }

      }

    });

    const conversations = await Promise.all(

      matches.map(async (match) => {

        // Identify the other person

        const otherUser =

          match.userOneId === user.id

            ? match.userTwo

            : match.userOne;

        const age =
          this.profilesService.calculateAge(
            otherUser.dateOfBirth
          );

        if (age < 18) {
          return null;
        }

        // Retrieve signed profile image

        const profileImage =
          await this.profilesService
            .getMatchedProfileImage(
              otherUser.id,
              otherUser.profileImage
            );

        const lastMessage =
          match.messages[0] ?? null;

        return {

          matchId: match.id,

          matchedAt: match.createdAt,

          profile: {

            id: otherUser.id,

            fullName: otherUser.fullName,

            username: otherUser.username,

            profileImage

          },

          lastMessage,

          unreadCount: match._count.messages,

          lastActivity:
            lastMessage?.createdAt ??
            match.createdAt

        };

      })

    );

    // Sort conversations by latest activity

    const activeConversations = conversations

      .filter(item => item !== null)

      .sort((a, b) =>

        b.lastActivity.getTime() -
        a.lastActivity.getTime()

      );

    // Calculate total unread messages

    const totalUnread = activeConversations.reduce(

      (total, conversation) =>

        total + conversation.unreadCount,

      0

    );

    return {

      success: true,

      currentUserId: user.id,

      totalConversations: activeConversations.length,

      totalUnread,

      conversations: activeConversations

    };

  }

  // Mark incoming messages as read

  async markMessagesAsRead(
    token: string,
    matchId: string
  ) {

    const user = await this.verifyChatUser(token);

    return this.prisma.$transaction(async (tx) => {

      const conversation =
        await this.requireActiveMatch(
          tx,
          user.id,
          matchId
        );

      const readAt = new Date();

      const result = await tx.message.updateMany({

        where: {

          matchId,

          senderId: conversation.receiverId,

          readAt: null

        },

        data: {
          readAt
        }

      });

      return {

        success: true,

        message: 'Messages marked as read',

        matchId,

        readerId: user.id,

        otherUserId: conversation.receiverId,

        updatedCount: result.count,

        readAt

      };

    });

  }

  // Retrieve total unread message count

  async getUnreadCount(token: string) {

    const user = await this.verifyChatUser(token);

    const count = await this.prisma.message.count({

      where: {

        readAt: null,

        senderId: {
          not: user.id
        },

        match: {

          isActive: true,

          OR: [

            { userOneId: user.id },

            { userTwoId: user.id }

          ],

          userOne: {
            isActive: true
          },

          userTwo: {
            isActive: true
          }

        }

      }

    });

    return {

      success: true,

      totalUnread: count

    };

  }

}