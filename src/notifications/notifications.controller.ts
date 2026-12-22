import {
  Controller,
  Get,
  Param,
  Patch,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';






@Controller('notifications')
export class NotificationsController {

  constructor(private readonly notificationsService: NotificationsService) { }



  private extractPrincipal(req: {
    user?: { email?: string; sub?: string; username?: string };
  }): string {
    const principal = req.user?.email ?? req.user?.username ?? req.user?.sub;
    if (!principal) {
      throw new UnauthorizedException('Authenticated user not found');
    }
    return principal;
  }

  @Get()
  async getUserNotifications(@Req() req: any) {
    const notifications = await this.notificationsService.getUserNotifications(
      this.extractPrincipal(req),
    );
    return {
      status: 200,
      message: 'Notifications retrieved successfully',
      data: notifications,
    };
  }

  @Get('unread-count')
  async getUnreadCount(@Req() req: any) {
    const count = await this.notificationsService.getUnreadCount(
      this.extractPrincipal(req),
    );
    return {
      status: 200,
      message: 'Unread notification count retrieved successfully',
      data: count,
    };
  }



  @Patch(':id/read')
  async markAsRead(@Param('id') id: string, @Req() req: any) {
    await this.notificationsService.markAsRead(id, this.extractPrincipal(req));
    return {
      status: 200,
      message: 'Notification marked as read',
      data: null,
    };
  }


}
