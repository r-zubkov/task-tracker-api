import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ref } from '../../openapi/response-schemas';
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

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiOperation({
    summary: 'Register a user',
    description:
      'New accounts have the user role. Sign in separately for a token.',
  })
  @ApiCreatedResponse({
    description: 'ID of the new record.',
    schema: ref('CreatedId'),
  })
  @ApiConflictResponse({
    description: 'Email already registered.',
    schema: ref('ApiError'),
  })
  @Post('sign-up')
  @Public()
  public async signUp(@Body(new ValidationPipe()) user: CreateUserDto) {
    return await this.authService.signUp(user);
  }

  @ApiOperation({ summary: 'Sign in' })
  @ApiOkResponse({
    description: 'Access token and lifetime.',
    schema: ref('AccessToken'),
  })
  @ApiUnauthorizedResponse({
    description: 'Invalid credentials or inactive account.',
    schema: ref('ApiError'),
  })
  @Post('sign-in')
  @HttpCode(200)
  @Public()
  public async signIn(
    @Body(new ValidationPipe()) credentials: UserCredentialsDto,
  ) {
    return await this.authService.signIn(credentials);
  }
}
