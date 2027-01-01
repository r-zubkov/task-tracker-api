import { PageQueryDto } from '../../shared/dto/page-query.dto';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Query,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  ValidationPipe,
} from '@nestjs/common';
import { UserService } from './user.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { Role } from '../../core/decorators/role.decorator';
import { UserRole } from './user.entity';
import type { AuthenticatedRequest } from '../../core/interfaces/request.interface';

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  @Role(UserRole.admin)
  list(
    @Req() request: AuthenticatedRequest,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.userService.list(request.user, page);
  }

  @Get(':userId')
  getById(
    @Req() request: AuthenticatedRequest,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.userService.getById(request.user, userId);
  }

  @Get(':userId/tracked-time')
  getTrackedTime(
    @Req() request: AuthenticatedRequest,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.userService.getTrackedTime(request.user, userId);
  }

  @Patch(':userId')
  @HttpCode(204)
  update(
    @Req() { user: actor }: AuthenticatedRequest,
    @Body(new ValidationPipe()) user: UpdateUserDto,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.userService.update(actor, user, userId);
  }

  @Post(':userId/promote')
  @HttpCode(204)
  @Role(UserRole.admin)
  promote(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.userService.promote(userId);
  }

  @Delete(':userId')
  @HttpCode(204)
  @Role(UserRole.admin)
  block(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.userService.block(userId);
  }

  @Post(':userId/activate')
  @HttpCode(204)
  @Role(UserRole.admin)
  unblock(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.userService.unblock(userId);
  }
}
