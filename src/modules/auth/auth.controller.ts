import {
  Body,
  Controller,
  HttpCode,
  Post,
  ValidationPipe,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { UserCredentialsDto } from '../user/dto/user-credentials.dto';
import { Public } from '../../core/decorators/public.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('sign-up')
  @Public()
  public async signUp(@Body(new ValidationPipe()) user: CreateUserDto) {
    return await this.authService.signUp(user);
  }

  @Post('sign-in')
  @HttpCode(200)
  @Public()
  public async signIn(
    @Body(new ValidationPipe()) credentials: UserCredentialsDto,
  ) {
    return await this.authService.signIn(credentials);
  }
}
