import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type User } from '../auth/user.js';
import { pageNumber, type Page } from '../paging.js';
import { ReviewItemsService, type ReviewItem } from './review-items.service.js';

const listSchema = z.object({
  status: z.enum(['open', 'closed']).default('open'),
  page: pageNumber,
});
const closeSchema = z.object({
  note: z.string().trim().min(5, 'Write what was done.').max(1000),
});

@Controller('review-items')
@Roles('LAB_STAFF')
export class ReviewItemsController {
  constructor(private readonly reviewItems: ReviewItemsService) {}

  @Get()
  list(
    @Query({ schema: listSchema }) query: z.infer<typeof listSchema>,
    @CurrentUser() user: User,
  ): Page<ReviewItem> {
    return this.reviewItems.list(query.status, query.page, user);
  }

  @Post(':id/close')
  @HttpCode(204)
  close(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: closeSchema }) body: z.infer<typeof closeSchema>,
    @CurrentUser() user: User,
  ): void {
    this.reviewItems.close(id, body.note, user);
  }
}
