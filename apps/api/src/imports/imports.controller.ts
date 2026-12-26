import {
  BadRequestException,
  Controller,
  Get,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser, Roles, type User } from '../auth/user.js';
import { ImportsService, type ImportSummary } from './imports.service.js';

const MAX_FILE_BYTES = 5 * 1024 * 1024;

@Controller('imports')
@Roles('LAB_STAFF')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get()
  list(@CurrentUser() user: User): ImportSummary[] {
    return this.imports.list(user);
  }

  // The file stays in memory: no copy of patient data is left on disk.
  @Post()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }),
  )
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: User,
  ): ImportSummary {
    if (!file) throw new BadRequestException('Choose a file to import.');
    return this.imports.importFile(file.originalname, file.buffer, user);
  }
}
