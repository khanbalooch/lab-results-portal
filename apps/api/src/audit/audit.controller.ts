import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type User } from '../auth/user.js';
import { pageNumber, type Page } from '../paging.js';
import { AuditService, type AuditRow } from './audit.service.js';

const listSchema = z.object({ page: pageNumber });

@Controller('audit')
@Roles('DOCTOR')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(
    @Query({ schema: listSchema }) query: z.infer<typeof listSchema>,
    @CurrentUser() user: User,
  ): Page<AuditRow> {
    return this.audit.list(query.page, user.id);
  }
}
