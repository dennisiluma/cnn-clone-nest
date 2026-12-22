import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { DbModule } from './db/db.module.js';
import { JwtModule } from './jwt/jwt.module.js';
import { JwtModule as NestJwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { MailModule } from './mail/mail.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AwsModule } from './aws/aws.module.js';
import { JwtAuthGuard, RolesGuard } from './auth/auth-guard.js';
import { APP_GUARD } from '@nestjs/core';
import { UsersModule } from './users/users.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { ArticlesModule } from './articles/articles.module.js';
import { CommentsModule } from './comments/comments.module.js';
import { SubscriptionsModule } from './subscriptions/subscriptions.module.js';
import { AnalyticsModule } from './analytics/analytics.module.js';




@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    NestJwtModule.register({ global: true }),
    DbModule,
    JwtModule,
    MailModule,
    NotificationsModule,
    AuthModule,
    AwsModule,
    UsersModule,
    CategoriesModule,
    ArticlesModule,
    CommentsModule,
    SubscriptionsModule,
    AnalyticsModule,

  ],
  controllers: [AppController],
  providers: [AppService,
    
    {provide: APP_GUARD,  useClass: JwtAuthGuard },
    {provide: APP_GUARD,  useClass: RolesGuard },
  ],
})
export class AppModule { }
