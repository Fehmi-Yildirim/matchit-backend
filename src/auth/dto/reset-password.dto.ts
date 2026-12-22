import type { ResetPasswordRequest } from '@matchit/shared-core';
import { IsString, MinLength } from 'class-validator';

export class ResetPasswordDto implements ResetPasswordRequest {
  @IsString()
  token: string;

  @IsString()
  @MinLength(8)
  newPassword: string;
}
