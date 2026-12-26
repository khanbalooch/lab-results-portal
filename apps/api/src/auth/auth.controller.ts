import { promisify } from 'node:util';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from './auth.service.js';
import { CurrentUser, Public, Roles, type User } from './user.js';

export const SESSION_COOKIE = 'lab_portal_session';

const loginSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
});

@Controller('auth')
@Roles('DOCTOR', 'LAB_STAFF')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('login')
  @HttpCode(200)
  async login(
    @Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>,
    @Req() request: Request,
  ): Promise<User> {
    const user = await this.auth.checkPassword(body.username, body.password);
    if (!user) {
      // The typed username is not logged: people type passwords there by mistake.
      this.audit.record({ userId: null, action: 'LOGIN_FAILED' });
      throw new UnauthorizedException('Wrong username or password.');
    }
    // A new session ID at login prevents session fixation.
    await promisify(request.session.regenerate.bind(request.session))();
    request.session.userId = user.id;
    request.session.startedAt = Date.now();
    this.audit.record({ userId: user.id, action: 'LOGIN' });
    return user;
  }

  @Get('me')
  me(@CurrentUser() user: User): User {
    return user;
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @CurrentUser() user: User,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    this.audit.record({ userId: user.id, action: 'LOGOUT' });
    await promisify(request.session.destroy.bind(request.session))();
    response.clearCookie(SESSION_COOKIE);
  }
}
