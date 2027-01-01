import {
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiAuthenticated, ApiId } from '../../openapi/api.decorators';
import { page, ref, trackedTime } from '../../openapi/response-schemas';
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

@ApiTags('Users')
@ApiAuthenticated()
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @ApiOperation({ summary: 'List users', description: 'Administrator only.' })
  @ApiOkResponse({ description: 'Page of users.', schema: page('User') })
  @ApiForbiddenResponse({
    description: 'Administrator required.',
    schema: ref('ApiError'),
  })
  @Get()
  @Role(UserRole.admin)
  list(
    @Req() request: AuthenticatedRequest,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.userService.list(request.user, page);
  }

  @ApiOperation({
    summary: 'Read a user profile',
    description:
      'Account owner or administrator. Administrators also receive owned projects and memberships.',
  })
  @ApiId('userId')
  @ApiNotFoundResponse({
    description: 'Missing user or profile outside the caller’s access.',
    schema: ref('ApiError'),
  })
  @ApiOkResponse({
    description: 'The user profile.',
    schema: ref('UserProfile'),
  })
  @Get(':userId')
  getById(
    @Req() request: AuthenticatedRequest,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.userService.getById(request.user, userId);
  }

  @ApiOperation({
    summary: 'Read a personal time report',
    description:
      'Account owner or administrator. Entries from inaccessible projects appear together in a final object with only dates and durations. An empty report is an empty array.',
  })
  @ApiId('userId')
  @ApiNotFoundResponse({
    description: 'Missing user or profile outside the caller’s access.',
    schema: ref('ApiError'),
  })
  @ApiOkResponse({
    description: 'Tasks with time entries and any historical time.',
    schema: trackedTime,
  })
  @Get(':userId/tracked-time')
  getTrackedTime(
    @Req() request: AuthenticatedRequest,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.userService.getTrackedTime(request.user, userId);
  }

  @ApiOperation({
    summary: 'Update a user profile',
    description:
      'Account owner or administrator. Supply at least one field. Omit fields to retain them. Send null to clear optional profile fields.',
  })
  @ApiId('userId')
  @ApiNotFoundResponse({
    description: 'Missing user or profile outside the caller’s access.',
    schema: ref('ApiError'),
  })
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Account owner or administrator required.',
    schema: ref('ApiError'),
  })
  @Patch(':userId')
  @HttpCode(204)
  update(
    @Req() { user: actor }: AuthenticatedRequest,
    @Body(new ValidationPipe()) user: UpdateUserDto,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.userService.update(actor, user, userId);
  }

  @ApiOperation({
    summary: 'Promote a user to administrator',
    description:
      'Administrator only. Repeating a successful promotion returns 204.',
  })
  @ApiId('userId')
  @ApiNotFoundResponse({
    description: 'Missing user or profile outside the caller’s access.',
    schema: ref('ApiError'),
  })
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Administrator required.',
    schema: ref('ApiError'),
  })
  @ApiConflictResponse({
    description: 'Cannot promote a blocked user.',
    schema: ref('ApiError'),
  })
  @Post(':userId/promote')
  @HttpCode(204)
  @Role(UserRole.admin)
  promote(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.userService.promote(userId);
  }

  @ApiOperation({
    summary: 'Block a user and revoke access tokens',
    description: 'Administrator only. Blocking preserves task assignments.',
  })
  @ApiId('userId')
  @ApiNotFoundResponse({
    description: 'Missing user or profile outside the caller’s access.',
    schema: ref('ApiError'),
  })
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Administrator required.',
    schema: ref('ApiError'),
  })
  @ApiConflictResponse({
    description:
      'Cannot block the last active administrator or a project owner.',
    schema: ref('ApiError'),
  })
  @Delete(':userId')
  @HttpCode(204)
  @Role(UserRole.admin)
  block(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.userService.block(userId);
  }

  @ApiOperation({
    summary: 'Reactivate a user',
    description: 'Administrator only. The user must sign in again.',
  })
  @ApiId('userId')
  @ApiNotFoundResponse({
    description: 'Missing user or profile outside the caller’s access.',
    schema: ref('ApiError'),
  })
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Administrator required.',
    schema: ref('ApiError'),
  })
  @Post(':userId/activate')
  @HttpCode(204)
  @Role(UserRole.admin)
  unblock(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.userService.unblock(userId);
  }
}
