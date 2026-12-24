import { EmailService } from './email.service';
import { EmailMessage, EmailProvider } from './email-provider.interface';

describe('EmailService', () => {
  let service: EmailService;

  const provider: jest.Mocked<EmailProvider> = {
    send: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new EmailService(provider);
  });

  it('sends an email through the configured provider', async () => {
    const message: EmailMessage = {
      to: 'candidate@example.com',
      subject: 'Password reset',
      html: '<p>Reset your password</p>',
      text: 'Reset your password',
    };

    await service.send(message);

    expect(provider.send.mock.calls).toEqual([[message]]);
  });

  it('propagates provider errors', async () => {
    provider.send.mockRejectedValueOnce(new Error('Delivery failed'));

    await expect(
      service.send({
        to: 'candidate@example.com',
        subject: 'Password reset',
        html: '<p>Reset</p>',
        text: 'Reset',
      }),
    ).rejects.toThrow('Delivery failed');
  });
});
