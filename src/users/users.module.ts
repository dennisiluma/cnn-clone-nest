import { Module } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { UsersController } from './users.controller.js';
import { AwsModule } from '../aws/aws.module.js';
import { AdminUsersController } from './admin-users.controller.js';

@Module({
  imports: [AwsModule],
  controllers: [UsersController, AdminUsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule { }
