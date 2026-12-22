import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { AuthService } from './auth.service.js';
import {
  ForgotPasswordRequestDto,
  LoginRequestDto,
  RegisterRequestDto,
  ResetPasswordRequestDto,
} from './dto/auth.dto.js';
import { Public } from './auth-guard.js';


@Public()
@Controller('auth')
export class AuthController {

  constructor(private readonly authService: AuthService) { }



  @Post('register')
  @HttpCode(HttpStatus.OK)
  registerUser(@Body() request: RegisterRequestDto) {
    return this.authService.registerUser(request);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  loginUser(@Body() request: LoginRequestDto) {
    return this.authService.loginUser(request);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  forgotPassword(@Body() request: ForgotPasswordRequestDto) {
    return this.authService.forgotPassword(request);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() request: ResetPasswordRequestDto) {
    return this.authService.resetPassword(request);
  }

}
