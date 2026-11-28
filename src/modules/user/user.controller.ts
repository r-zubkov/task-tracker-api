import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { UserService } from './user.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { TaskService } from '../task/task.service';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { Role } from '../../core/decorators/role.decorator';
import { UserRole } from './user.entity';
import { ProfileUpdate } from '../../core/decorators/profile-update.decorator';
import type { AuthenticatedRequest } from '../../core/interfaces/request.interface';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly taskService: TaskService,
  ) {}

  @Get()
  @Role(UserRole.admin)
  getAll(@Req() request: AuthenticatedRequest) {
    return this.userService.getAll(request.user);
  }

  @Get(':uuid')
  get(
    @Req() request: AuthenticatedRequest,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.userService.get(request.user, uuid);
  }

  @Get(':userUuid/tracked-time')
  getTasksByUser(@Param('userUuid', ParseUUIDPipe) uuid: string) {
    return this.taskService.getUserTrackedTime(uuid);
  }

  @Patch(':userUUID')
  @ProfileUpdate()
  update(
    @Body(new ValidationPipe()) user: UpdateUserDto,
    @Param('userUUID', ParseUUIDPipe) uuid: string,
  ) {
    return this.userService.update(user, uuid);
  }

  @Delete(':uuid')
  @Role(UserRole.admin)
  block(@Param('uuid', ParseUUIDPipe) uuid: string) {
    return this.userService.delete(uuid);
  }

  @Post(':uuid/activate')
  @Role(UserRole.admin)
  unblock(@Param('uuid', ParseUUIDPipe) uuid: string) {
    return this.userService.restore(uuid);
  }
}
