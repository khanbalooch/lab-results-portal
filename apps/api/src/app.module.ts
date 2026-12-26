import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuditController } from './audit/audit.controller.js';
import { AuditService } from './audit/audit.service.js';
import { AccessGuard } from './auth/access.guard.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { config } from './config.js';
import { DbModule } from './db.js';
import { ImportsController } from './imports/imports.controller.js';
import { ImportsService } from './imports/imports.service.js';
import { ReviewItemsController } from './imports/review-items.controller.js';
import { ReviewItemsService } from './imports/review-items.service.js';
import { loadReferenceRanges, REFERENCE_RANGES } from './lab/flags.js';
import { ResultsController } from './results/results.controller.js';
import { ResultsService } from './results/results.service.js';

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
      // Every request comes from the local Next.js proxy, so this caps all logins
      // together. X-Forwarded-For is ignored because a client can forge it.
      { name: 'address', ttl: MINUTE, limit: 30 },
    ]),
  ],
  controllers: [
    AuditController,
    AuthController,
    ImportsController,
    ResultsController,
    ReviewItemsController,
  ],
  providers: [
    AuditService,
    AuthService,
    ImportsService,
    ResultsService,
    ReviewItemsService,
    {
      provide: REFERENCE_RANGES,
      useFactory: () => loadReferenceRanges(config.referenceRangesPath),
    },
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
  ],
})
export class AppModule {}
