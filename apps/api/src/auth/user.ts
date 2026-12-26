import {
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';

export type Role = 'DOCTOR' | 'LAB_STAFF';

export interface User {
  id: number;
  username: string;
  displayName: string;
  role: Role;
}

export type AuthedRequest = Request & { user?: User };

declare module 'express-session' {
  interface SessionData {
    userId: number;
    startedAt: number;
  }
}

export const PUBLIC = 'public';
export const Public = () => SetMetadata(PUBLIC, true);

export const ROLES = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthedRequest>().user,
);
