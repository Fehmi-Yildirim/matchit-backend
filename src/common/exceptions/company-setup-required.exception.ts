import { ConflictException } from '@nestjs/common';

export class CompanySetupRequiredException extends ConflictException {
    constructor() {
        super({
            statusCode: 409,
            error: 'Conflict',
            code: 'COMPANY_SETUP_REQUIRED',
            message: 'Register a company before using recruiter features',
        });
    }
}