import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  Type,
  mixin,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';

export function PhotoUploadInterceptor(): Type<NestInterceptor> {
  @Injectable()
  class PhotoUploadInterceptorMixin implements NestInterceptor {
    private readonly delegate: NestInterceptor;

    constructor(configService: ConfigService) {
      const maxFileSize = configService.get<number>(
        'PHOTO_MAX_FILE_SIZE_BYTES',
        5 * 1024 * 1024,
      );

      const MulterInterceptor = FileInterceptor('photo', {
        limits: {
          fileSize: maxFileSize,
          files: 1,
        },
        fileFilter: (_req, file, callback) => {
          const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

          if (!allowedTypes.includes(file.mimetype)) {
            callback(
              new Error('Only JPEG, PNG, and WebP images are allowed'),
              false,
            );
            return;
          }

          callback(null, true);
        },
      });

      this.delegate = new MulterInterceptor();
    }

    intercept(context: ExecutionContext, next: CallHandler) {
      return this.delegate.intercept(context, next);
    }
  }

  return mixin(PhotoUploadInterceptorMixin);
}
