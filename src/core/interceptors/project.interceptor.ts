import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  HttpException,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { from, Observable } from 'rxjs';
import type { Project } from '../../modules/project/project.entity';
import { ProjectService } from '../../modules/project/project.service';
import { catchError, switchMap, tap } from 'rxjs/operators';
import type { AuthenticatedRequest } from '../interfaces/request.interface';

@Injectable()
export class ProjectInterceptor implements NestInterceptor<unknown, unknown> {
  constructor(private projectService: ProjectService) {}

  /**
   * check id validity
   * then and add project to request
   * or return 404 if not
   */
  intercept(
    context: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<unknown> {
    const request = context.switchToHttp().getRequest<
      AuthenticatedRequest & {
        params: { projectId: string };
        project?: Project;
      }
    >();
    const { user, params } = request;
    const { projectId } = params;

    return from(
      new ParseUUIDPipe().transform(projectId, { type: 'param' }),
    ).pipe(
      catchError(() => {
        throw new HttpException('Invalid UUID', HttpStatus.BAD_REQUEST);
      }),
      switchMap(() => {
        const projectEntity = this.projectService.findEntity(user, projectId);
        return from(projectEntity).pipe(
          tap((entity) => {
            if (!entity) {
              throw new HttpException(
                'Project not found',
                HttpStatus.NOT_FOUND,
              );
            }
            request.project = entity;
          }),
          switchMap(() => next.handle()),
        );
      }),
    );
  }
}
