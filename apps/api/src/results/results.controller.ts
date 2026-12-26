import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type User } from '../auth/user.js';
import { FLAGS } from '../lab/flags.js';
import { pageNumber } from '../paging.js';
import {
  ResultsService,
  type Result,
  type ResultPage,
} from './results.service.js';

const searchSchema = z.object({
  page: pageNumber,
  flag: z.enum(FLAGS).optional(),
  reviewed: z.boolean().optional(),
  patient: z.string().trim().max(100).optional(),
});

@Controller('results')
@Roles('DOCTOR')
export class ResultsController {
  constructor(private readonly results: ResultsService) {}

  // POST, because a patient name must not end up in a URL.
  @Post('search')
  @HttpCode(200)
  search(
    @Body({ schema: searchSchema }) filter: z.infer<typeof searchSchema>,
    @CurrentUser() user: User,
  ): ResultPage {
    return this.results.search(filter, user);
  }

  @Get(':id')
  view(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
  ): Result {
    return this.results.view(id, user);
  }

  @Post(':id/review')
  @HttpCode(200)
  review(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
  ): Result {
    return this.results.review(id, user);
  }
}
