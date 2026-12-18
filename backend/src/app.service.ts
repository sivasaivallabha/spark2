import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service.js';

@Injectable()
export class AppService {

  constructor(private readonly prisma: PrismaService) {}

  getHello(): string {
    return 'Hello World!';
  }

  async checkDatabase() {
    try {

      const totalProfiles = await this.prisma.profile.count();

      return {
        success: true,
        message: 'Database connected successfully',
        database: 'PostgreSQL',
        totalProfiles: totalProfiles,
      };

    } catch {

      throw new ServiceUnavailableException(
        'Database connection failed',
      );

    }
  }
}