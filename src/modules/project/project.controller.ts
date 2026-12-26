import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  ValidationPipe,
} from '@nestjs/common';
import { ProjectService } from './project.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { UserRole } from '../user/user.entity';
import { Role } from '../../core/decorators/role.decorator';
import type { AuthenticatedRequest } from '../../core/interfaces/request.interface';

@Controller('projects')
export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  @Get()
  getAll(@Req() request: AuthenticatedRequest) {
    return this.projectService.getAll(request.user);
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

  @Patch(':uuid')
  @Role(UserRole.admin)
  update(
    @Body(new ValidationPipe()) project: UpdateProjectDto,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.projectService.update(project, uuid);
  }

  @Post(':uuid/suspend')
  @Role(UserRole.admin)
  suspend(@Param('uuid', ParseUUIDPipe) uuid: string) {
    return this.projectService.delete(uuid);
  }

  @Post(':uuid/activate')
  @Role(UserRole.admin)
  activate(@Param('uuid', ParseUUIDPipe) uuid: string) {
    return this.projectService.restore(uuid);
  }
}
