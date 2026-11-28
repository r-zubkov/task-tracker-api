import type { Request } from 'express';
import type { Project } from '../../modules/project/project.entity';
import type { User } from '../../modules/user/user.entity';

export interface AuthenticatedRequest extends Request<
  Request['params'],
  unknown,
  unknown
> {
  user: User;
}

export interface ProjectRequest extends AuthenticatedRequest {
  project: Project;
}
