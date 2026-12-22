import type { ForgotPasswordRequest } from '@matchit/shared-core';
import { IsEmail } from 'class-validator';

export class ForgotPasswordDto implements ForgotPasswordRequest {
  @IsEmail()
  email: string;
}
