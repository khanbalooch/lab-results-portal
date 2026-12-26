import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuditService } from './audit/audit.service.js';
import { AccessGuard } from './auth/access.guard.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { DbModule } from './db.js';

const MINUTE = 60_000;

@Module({
  imports: [
    DbModule,
    // Only the login route uses these limits.
    ThrottlerModule.forRoot([
      {
        name: 'username',
        ttl: MINUTE,
        limit: 5,
        getTracker: (req) =>
          String(req.body?.username ?? '')
            .trim()
            .toLowerCase(),
      },
      { name: 'address', ttl: MINUTE, limit: 30 },
    ]),
  ],
  controllers: [AuthController],
  providers: [
    AuditService,
    AuthService,
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
  ],
})
export class AppModule {}
