import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ChangePasswordRequestDto } from './dto/user.dto.js';
import { UsersService } from './users.service.js';




@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) { }


  private extractPrincipal(req: {
    user?: { email?: string; username?: string; sub?: string };
  }): string {
    const principal = req.user?.email ?? req.user?.username ?? req.user?.sub;
    if (!principal) {
      throw new UnauthorizedException('Authenticated user not found');
    }
    return principal;
  }


  @Get('profile')
  async getMyProfile(@Req() req: any) {
    const profile = await this.usersService.getUserAccountProfile(
      this.extractPrincipal(req),
    );
    return {
      status: 200,
      message: 'user profile fetched successfully',
      data: profile,
    };
  }


  @Post('profile-picture')
  @UseInterceptors(FileInterceptor('file'))
  async uploadProfilePicture(
    @UploadedFile() file: any,
    @Req() req: any,
  ) {
    const imageUrl = await this.usersService.uploadProfilePicture(
      this.extractPrincipal(req),
      file,
    );
    return {
      status: 200,
      message: 'Profile picture uploaded successfully',
      data: imageUrl,
    };
  }


  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Body() request: ChangePasswordRequestDto,
    @Req() req: any,
  ) {
    await this.usersService.changePassword(this.extractPrincipal(req), request);
    return {
      status: 200,
      message: 'Password changed successfully',
      data: null,
    };
  }
}
