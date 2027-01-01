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
  list(
    @Req() request: AuthenticatedRequest,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.projectService.list(request.user, page);
  }

  @Get(':projectId')
  getById(
    @Req() request: AuthenticatedRequest,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.projectService.getById(request.user, projectId);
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

  @Patch(':projectId')
  @HttpCode(204)
  @Role(UserRole.admin)
  update(
    @Body(new ValidationPipe()) project: UpdateProjectDto,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.projectService.update(project, projectId);
  }

  @Post(':projectId/suspend')
  @HttpCode(204)
  @Role(UserRole.admin)
  suspend(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.projectService.suspend(projectId);
  }

  @Post(':projectId/activate')
  @HttpCode(204)
  @Role(UserRole.admin)
  activate(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.projectService.activate(projectId);
  }
}
