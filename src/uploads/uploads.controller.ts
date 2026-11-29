import {
  BadRequestException,
  Controller,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';
import { mkdirSync } from 'fs';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

const UPLOAD_ROOT = join(process.cwd(), 'uploads');
const ALLOWED_SCOPES = ['products', 'categories'] as const;

type UploadScope = (typeof ALLOWED_SCOPES)[number];

function uploadScope(value: unknown): UploadScope {
  const scope = typeof value === 'string' ? value.trim() : 'products';
  if (ALLOWED_SCOPES.includes(scope as UploadScope)) {
    return scope as UploadScope;
  }
  return 'products';
}

@UseGuards(JwtAuthGuard)
@Controller('uploads')
export class UploadsController {
  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 25 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const allowed =
          file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/');
        cb(null, allowed);
      },
      storage: diskStorage({
        destination: (req, _file, cb) => {
          const scope = uploadScope(req.query?.['scope']);
          const dir = join(UPLOAD_ROOT, scope);
          mkdirSync(dir, { recursive: true });
          cb(null, dir);
        },
        filename: (_req, file, cb) => {
          const ext = extname(file.originalname) || '';
          cb(null, `${randomUUID()}${ext}`);
        },
      }),
    }),
  )
  upload(
    @UploadedFile() file: Express.Multer.File,
    @Query('scope') scope?: string,
  ) {
    if (!file) {
      throw new BadRequestException('File is required');
    }
    const folder = uploadScope(scope);
    return {
      url: `/uploads/${folder}/${file.filename}`,
    };
  }
}