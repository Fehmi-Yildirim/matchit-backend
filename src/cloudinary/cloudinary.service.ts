import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { Readable } from 'node:stream';

export interface CloudinaryPhoto {
  publicId: string;
  mimeType: string;
  stream: Readable;
}

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);

  constructor(private readonly configService: ConfigService) {}

  private configure(): void {
    const cloudName = this.configService.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.configService.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.configService.get<string>('CLOUDINARY_API_SECRET');

    if (!cloudName || !apiKey || !apiSecret) {
      throw new InternalServerErrorException('Cloudinary is not configured');
    }

    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
  }

  async uploadPhoto(
    buffer: Buffer,
    candidateId: string,
  ): Promise<{ publicId: string }> {
    this.configure();

    return new Promise((resolve, reject) => {
      const upload = cloudinary.uploader.upload_stream(
        {
          folder: 'matchit/profile-photos',
          public_id: `${candidateId}-${Date.now()}`,
          resource_type: 'image',
          allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
          overwrite: false,
        },
        (error, result) => {
          if (error || !result) {
            reject(
              new InternalServerErrorException(
                'Unable to upload profile photo',
              ),
            );
            return;
          }

          resolve({ publicId: result.public_id });
        },
      );

      upload.end(buffer);
    });
  }

  async getPhoto(publicId: string): Promise<CloudinaryPhoto> {
    this.configure();

    const url = cloudinary.url(publicId, {
      secure: true,
      resource_type: 'image',
    });

    const response = await fetch(url);

    if (!response.ok) {
      this.logger.error(
        `Cloudinary photo retrieval failed with status ${response.status}`,
      );
      throw new InternalServerErrorException(
        'Unable to retrieve profile photo',
      );
    }

    const mimeType = response.headers.get('content-type')?.split(';')[0];

    if (
      !mimeType ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)
    ) {
      throw new InternalServerErrorException(
        'Cloudinary returned an unsupported photo type',
      );
    }

    const buffer = Buffer.from(await response.arrayBuffer());

    return {
      publicId,
      mimeType,
      stream: Readable.from([buffer]),
    };
  }

  async deletePhoto(publicId: string): Promise<void> {
    this.configure();

    const result: unknown = await cloudinary.uploader.destroy(publicId, {
      resource_type: 'image',
      invalidate: true,
    });

    if (
      typeof result !== 'object' ||
      result === null ||
      !('result' in result) ||
      (result.result !== 'ok' && result.result !== 'not found')
    ) {
      throw new Error('Unable to delete profile photo from Cloudinary');
    }
  }
}
