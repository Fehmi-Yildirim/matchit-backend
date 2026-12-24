import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { ContactService } from './contact.service';
import { CreateContactDto } from './dto/create-contact.dto';

@Controller('contact')
@UseGuards(ThrottlerGuard)
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  @Post()
  @SkipThrottle({
    authLogin: true,
    authRegister: true,
    authForgotPassword: true,
    authResetPassword: true,
  })
  @Throttle({ contactSubmission: {} })
  submit(@Body() dto: CreateContactDto) {
    return this.contactService.submit(dto);
  }
}
