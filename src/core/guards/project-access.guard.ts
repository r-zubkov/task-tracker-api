import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { Project } from '../../modules/project/project.entity';
import { ProjectService } from '../../modules/project/project.service';
import type { AuthenticatedRequest } from '../interfaces/request.interface';

@Injectable()
export class ProjectAccessGuard implements CanActivate {
  private readonly projectIdPipe = new ParseUUIDPipe({
    exceptionFactory: () =>
      new HttpException('Invalid UUID', HttpStatus.BAD_REQUEST),
  });

  constructor(private readonly projectService: ProjectService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<
      AuthenticatedRequest & {
        params: { projectId: string };
        project?: Project;
      }
    >();
    const { user, params } = request;
    const { projectId } = params;

    await this.projectIdPipe.transform(projectId, { type: 'param' });
    const project = await this.projectService.findAccessibleById(
      user,
      projectId,
    );
    if (!project) {
      throw new HttpException('Project not found', HttpStatus.NOT_FOUND);
    }

    request.project = project;
    return true;
  }
}
