import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserService } from '../user/user.service';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { User } from '../user/user.entity';
import { LoginUserDto } from '../user/dto/login-user.dto';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UserService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async signUp(userDto: CreateUserDto): Promise<{ id: string }> {
    try {
      return await this.usersService.create(userDto);
    } catch {
      throw new HttpException(
        'An error occurred while registering user',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async signIn(loginUserDto: LoginUserDto) {
    const { id, tokenVersion } =
      await this.usersService.findByEmail(loginUserDto);
    return {
      accessToken: this.jwtService.sign({ sub: id, tokenVersion }),
      expiresIn: this.configService.getOrThrow<string>('AUTH_EXPIRESIN'),
    };
  }

  async validateUser(userId: string, tokenVersion: number): Promise<User> {
    const user = await this.usersService.findActiveByToken(
      userId,
      tokenVersion,
    );
    if (!user) {
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }
    return user;
  }
}
