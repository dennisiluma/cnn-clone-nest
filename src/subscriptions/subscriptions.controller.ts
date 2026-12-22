import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { Public, Roles } from '../auth/auth-guard.js';
import { SubscribeRequestDto } from './dto/subscription.dto.js';
import { SubscriptionsService } from './subscriptions.service.js';




@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) { }


  @Public()
  @Post('subscribe')
  @HttpCode(HttpStatus.OK)
  async subscribe(@Body() request: SubscribeRequestDto) {
    const data = await this.subscriptionsService.subscribe(request);
    return {
      status: 201,
      message: 'Successfully subscribed to CNN News Alerts!',
      data,
    };
  }

  @Public()
  @Post('unsubscribe')
  @HttpCode(HttpStatus.OK)
  async unsubscribe(@Query('email') email?: string) {
    if (!email) {
      throw new BadRequestException('Email is required');
    }
    await this.subscriptionsService.unsubscribe(email);
    return {
      status: 200,
      message: 'Successfully unsubscribed from newsletters.',
      data: null,
    };
  }


  @Roles('ADMIN')
  @Get('admin/all')
  async getAllSubscribers() {
    const subscribers = await this.subscriptionsService.getAllActiveSubscribers();
    return {
      status: 200,
      message: 'Active subscribers retrieved successfully',
      data: subscribers,
    };
  }

}
