import { Controller, Get } from '@nestjs/common';
import { Roles } from '../auth/auth-guard.js';
import { AnalyticsService } from './analytics.service.js';

@Controller('admin/analytics')
@Roles('ADMIN')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get()
  async getPlatformStatistics() {
    const stats = await this.analyticsService.getPlatformStatistics();
    return {
      status: 200,
      message: 'Platform statistics retrieved successfully',
      data: stats,
    };
  }
}
