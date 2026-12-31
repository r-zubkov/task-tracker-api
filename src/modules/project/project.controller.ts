import { PageQueryDto } from '../../shared/dto/page-query.dto';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Query,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { ProjectService } from './project.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { UserRole } from '../user/user.entity';
import { Role } from '../../core/decorators/role.decorator';
import type {
  AuthenticatedRequest,
  ProjectRequest,
} from '../../core/interfaces/request.interface';
import { ProjectAccessGuard } from '../../core/guards/project-access.guard';
import { TransferProjectOwnerDto } from './dto/transfer-project-owner.dto';

@Controller('projects')
export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  @Get()
  getAll(
    @Req() request: AuthenticatedRequest,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.projectService.getAll(request.user, page);
  }

  @Get(':uuid')
  get(
    @Req() request: AuthenticatedRequest,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.projectService.get(request.user, uuid);
  }

  @Post()
  @Role(UserRole.admin)
  create(
    @Body(new ValidationPipe()) project: CreateProjectDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectService.create(project, request.user);
  }

  @Put(':projectId/owner')
  @HttpCode(204)
  @Role(UserRole.admin)
  @UseGuards(ProjectAccessGuard)
  transferOwner(
    @Body() { userId }: TransferProjectOwnerDto,
    @Req() request: ProjectRequest,
  ) {
    return this.projectService.transferOwner(request.project, userId);
  }

  @Patch(':uuid')
  @HttpCode(204)
  @Role(UserRole.admin)
  update(
    @Body(new ValidationPipe()) project: UpdateProjectDto,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.projectService.update(project, uuid);
  }

  @Post(':uuid/suspend')
  @HttpCode(204)
  @Role(UserRole.admin)
  suspend(@Param('uuid', ParseUUIDPipe) uuid: string) {
    return this.projectService.delete(uuid);
  }

  @Post(':uuid/activate')
  @HttpCode(204)
  @Role(UserRole.admin)
  activate(@Param('uuid', ParseUUIDPipe) uuid: string) {
    return this.projectService.restore(uuid);
  }
}
