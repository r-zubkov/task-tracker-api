import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { AuthenticatedRequest } from '../interfaces/request.interface';

@Injectable()
export class ProfileUpdateGuard implements CanActivate {

  constructor(private userUUID?: string) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const { user } = request;
    const userUUID = this.userUUID || request.params.userUUID;

    return user.isAdmin || user.id === userUUID;
  }
}
