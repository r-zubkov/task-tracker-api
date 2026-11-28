import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { UserRole } from '../../modules/user/user.entity';
import type { AuthenticatedRequest } from '../interfaces/request.interface';

@Injectable()
export class UserRoleGuard implements CanActivate {

  constructor(private role: UserRole) {}

  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();

    return user.role === this.role;
  }
}
