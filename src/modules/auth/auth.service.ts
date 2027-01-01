import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserService } from '../user/user.service';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { User } from '../user/user.entity';
import { UserCredentialsDto } from '../user/dto/user-credentials.dto';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  signUp(userDto: CreateUserDto): Promise<{ id: string }> {
    return this.userService.create(userDto);
  }

  async signIn(credentials: UserCredentialsDto) {
    const { id, tokenVersion } =
      await this.userService.authenticate(credentials);
    return {
      accessToken: this.jwtService.sign({ sub: id, tokenVersion }),
      expiresIn: this.configService.getOrThrow<string>('AUTH_EXPIRESIN'),
    };
  }

  async validateToken(userId: string, tokenVersion: number): Promise<User> {
    const user = await this.userService.findActiveByToken(userId, tokenVersion);
    if (!user) {
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }
    return user;
  }
}
