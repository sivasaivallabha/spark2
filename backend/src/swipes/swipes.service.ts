import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ForbiddenException
} from '@nestjs/common';

import { PrismaService }
  from '../prisma/prisma.service.js';

import { ProfilesService }
  from '../profiles/profiles.service.js';

@Injectable()
export class SwipesService {

  constructor(
    private readonly prisma: PrismaService,
    private readonly profilesService: ProfilesService
  ) {}

  // Like another profile

  async likeProfile(
    token: string,
    receiverId: string
  ) {

    return this.processSwipe(
      token,
      receiverId,
      'LIKE'
    );

  }

  // Pass another profile

  async passProfile(
    token: string,
    receiverId: string
  ) {

    return this.processSwipe(
      token,
      receiverId,
      'PASS'
    );

  }

  // Common logic for LIKE and PASS

  private async processSwipe(
    token: string,
    receiverId: string,
    action: 'LIKE' | 'PASS'
  ) {

    // Verify authenticated user

    const user =
      await this.profilesService.verifyUser(token);

    const senderId = user.id.toLowerCase();

    receiverId = receiverId.toLowerCase();

    // Prevent self-likes and self-passes

    if (senderId === receiverId) {

      throw new BadRequestException(
        'You cannot swipe your own profile'
      );

    }

    // Maintain consistent UUID ordering

    const [userOneId, userTwoId] =
      [senderId, receiverId].sort();

    // Execute all database operations together

    return this.prisma.$transaction(async (tx) => {

      // Lock both profiles in a consistent order.
      // This handles simultaneous likes safely.

      await tx.$queryRaw`
        SELECT id
        FROM public.profiles
        WHERE id IN (
          ${userOneId}::uuid,
          ${userTwoId}::uuid
        )
        ORDER BY id
        FOR UPDATE
      `;

      // Retrieve sender and receiver

      const sender = await tx.profile.findUnique({
        where: {
          id: senderId
        }
      });

      const receiver = await tx.profile.findUnique({
        where: {
          id: receiverId
        }
      });

      // Validate sender

      if (!sender) {

        throw new NotFoundException(
          'Your profile was not found'
        );

      }

      if (!sender.isActive) {

        throw new ForbiddenException(
          'Your account is inactive'
        );

      }

      if (!sender.profileCompleted) {

        throw new BadRequestException(
          'Please complete your profile first'
        );

      }

      // Validate receiver

      if (
        !receiver ||
        !receiver.isActive ||
        !receiver.profileCompleted ||
        !receiver.profileImage
      ) {

        throw new NotFoundException(
          'Profile is unavailable'
        );

      }

      // Verify age requirements

      const senderAge =
        this.profilesService.calculateAge(
          sender.dateOfBirth
        );

      const receiverAge =
        this.profilesService.calculateAge(
          receiver.dateOfBirth
        );

      if (senderAge < 18 || receiverAge < 18) {

        throw new ForbiddenException(
          'Both users must be at least 18 years old'
        );

      }

      // Verify mutual dating preferences

      const genderCompatible =

        (
          sender.interestedIn === 'Everyone' ||
          sender.interestedIn === receiver.gender
        ) &&

        (
          receiver.interestedIn === 'Everyone' ||
          receiver.interestedIn === sender.gender
        );

      const ageCompatible =

        receiverAge >= sender.minAge &&
        receiverAge <= sender.maxAge &&
        senderAge >= receiver.minAge &&
        senderAge <= receiver.maxAge;

      if (!genderCompatible || !ageCompatible) {

        throw new ForbiddenException(
          'This profile is outside your dating preferences'
        );

      }

      // Prevent duplicate swipes

      const existingSwipe =
        await tx.swipe.findUnique({

          where: {
            senderId_receiverId: {
              senderId,
              receiverId
            }
          }

        });

      if (existingSwipe) {

        throw new ConflictException(
          'You have already swiped this profile'
        );

      }

      // Store swipe in database

      await tx.swipe.create({

        data: {
          senderId,
          receiverId,
          action
        }

      });

      // Return immediately for PASS

      if (action === 'PASS') {

        return {
          success: true,
          message: 'Profile passed successfully',
          action: 'PASS',
          isMatch: false,
          matchId: null
        };

      }

      // Check whether the other user
      // has already liked the sender

      const reverseSwipe =
        await tx.swipe.findUnique({

          where: {
            senderId_receiverId: {
              senderId: receiverId,
              receiverId: senderId
            }
          }

        });

      // A one-sided like

      if (!reverseSwipe || reverseSwipe.action !== 'LIKE') {

        return {
          success: true,
          message: 'Profile liked successfully',
          action: 'LIKE',
          isMatch: false,
          matchId: null
        };

      }

      // Both users liked each other.
      // Create a mutual match.

      const match = await tx.match.upsert({

        where: {
          userOneId_userTwoId: {
            userOneId,
            userTwoId
          }
        },

        update: {},

        create: {
          userOneId,
          userTwoId
        }

      });

      return {
        success: true,
        message: match.isActive
          ? "It's a match!"
          : 'Profile liked successfully',
        action: 'LIKE',
        isMatch: match.isActive,
        matchId: match.isActive ? match.id : null
      };

    }, {
      isolationLevel: 'ReadCommitted'
    });

  }
  // Retrieve authenticated user's mutual matches

async getMyMatches(token: string) {

  // Verify authenticated user

  const user =
    await this.profilesService.verifyUser(token);

  // Retrieve current profile

  const currentProfile =
    await this.prisma.profile.findUnique({

      where: {
        id: user.id
      }

    });

  if (!currentProfile) {

    throw new NotFoundException(
      'Profile not found'
    );

  }

  if (!currentProfile.isActive) {

    throw new ForbiddenException(
      'Account is inactive'
    );

  }

  if (
    this.profilesService.calculateAge(
      currentProfile.dateOfBirth
    ) < 18
  ) {

    throw new ForbiddenException(
      'You must be at least 18 years old'
    );

  }

  // Select only profile fields needed for matches

  const profileFields = {

    id: true,
    fullName: true,
    username: true,
    dateOfBirth: true,
    gender: true,
    city: true,
    bio: true,
    interests: true,
    occupation: true,
    education: true,
    lookingFor: true,
    profileImage: true

  } as const;

  // Retrieve active matches

  const matches =
    await this.prisma.match.findMany({

      where: {

        isActive: true,

        OR: [

          {
            userOneId: user.id
          },

          {
            userTwoId: user.id
          }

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
        }

      },

      orderBy: {
        createdAt: 'desc'
      }

    });

  // Prepare matched profile details

  const matchedProfiles = await Promise.all(

    matches.map(async (match) => {

      // Identify the other person

      const otherUser =
        match.userOneId === user.id
          ? match.userTwo
          : match.userOne;

      // Calculate age

      const age =
        this.profilesService.calculateAge(
          otherUser.dateOfBirth
        );

      if (age < 18) {
        return null;
      }

      // Find common interests

      const commonInterests =
        otherUser.interests.filter(
          interest =>
            currentProfile.interests.includes(interest)
        );

      // Generate temporary photograph URL

      const profileImage =
        await this.profilesService
          .getMatchedProfileImage(
            otherUser.id,
            otherUser.profileImage
          );

      return {

        matchId: match.id,

        matchedAt: match.createdAt,

        profile: {

          id: otherUser.id,
          fullName: otherUser.fullName,
          username: otherUser.username,
          age,
          gender: otherUser.gender,
          city: otherUser.city,
          bio: otherUser.bio,
          occupation: otherUser.occupation,
          education: otherUser.education,
          lookingFor: otherUser.lookingFor,
          interests: otherUser.interests,
          commonInterests,
          profileImage

        }

      };

    })

  );

  const activeMatches =
    matchedProfiles.filter(
      match => match !== null
    );

  return {

    success: true,

    message: activeMatches.length > 0
      ? 'Matches retrieved successfully'
      : 'No matches found',

    totalMatches: activeMatches.length,

    matches: activeMatches

  };

}

}