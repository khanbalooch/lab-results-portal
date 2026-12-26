import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from './auth.service.js';
import { PUBLIC, ROLES, type AuthedRequest, type Role } from './user.js';

const MAX_SESSION_MS = 12 * 60 * 60 * 1000;

/** Applied to every route. A route that declares no role is refused. */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const { userId, startedAt = 0 } = request.session;
    const expired = Date.now() - startedAt > MAX_SESSION_MS;
    // The role is read from the database each time, never from the cookie.
    const user = userId && !expired ? this.auth.findById(userId) : undefined;
    if (!user) throw new UnauthorizedException('Please sign in.');

    const allowed = this.reflector.getAllAndOverride<Role[]>(ROLES, targets);
    if (!allowed?.includes(user.role)) {
      this.audit.record({
        userId: user.id,
        action: 'ACCESS_DENIED',
        detail: { method: request.method, path: request.path },
      });
      throw new ForbiddenException('Your role cannot do this.');
    }
    request.user = user;
    return true;
  }
}
