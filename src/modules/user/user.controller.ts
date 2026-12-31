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
  getAll(
    @Req() request: AuthenticatedRequest,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.userService.getAll(request.user, page);
  }

  @Get(':uuid')
  get(
    @Req() request: AuthenticatedRequest,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.userService.get(request.user, uuid);
  }

  @Get(':uuid/tracked-time')
  getTrackedTime(
    @Req() request: AuthenticatedRequest,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.userService.getTrackedTime(request.user, uuid);
  }

  @Patch(':uuid')
  @HttpCode(204)
  update(
    @Req() { user: actor }: AuthenticatedRequest,
    @Body(new ValidationPipe()) user: UpdateUserDto,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.userService.update(actor, user, uuid);
  }

  @Post(':uuid/promote')
  @HttpCode(204)
  @Role(UserRole.admin)
  promote(@Param('uuid', ParseUUIDPipe) uuid: string) {
    return this.userService.promote(uuid);
  }

  @Delete(':uuid')
  @HttpCode(204)
  @Role(UserRole.admin)
  block(@Param('uuid', ParseUUIDPipe) uuid: string) {
    return this.userService.delete(uuid);
  }

  @Post(':uuid/activate')
  @HttpCode(204)
  @Role(UserRole.admin)
  unblock(@Param('uuid', ParseUUIDPipe) uuid: string) {
    return this.userService.restore(uuid);
  }
}
