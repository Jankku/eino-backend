import { config } from '../config.ts';
import { Logger } from './logger.ts';

export type EmailTemplate = {
  subject: string;
  text: string;
  category: 'confirm_email' | 'reset_password' | 'backup_code_used' | 'backup_codes_regenerated';
};

type SendResult = { success: boolean };

export const sendEmail = async ({
  recipient,
  template,
}: {
  recipient: string;
  template: EmailTemplate;
}): Promise<SendResult> => {
  if (config.EMAIL_MAILTRAP_TOKEN && config.EMAIL_SENDER) {
    if (!config.isProduction && !config.EMAIL_MAILTRAP_TEST_INBOX_ID) {
      return { success: false };
    }
    // Mailtrap's send API. Outside production, mail goes to the test inbox's sandbox.
    const url = config.isProduction
      ? 'https://send.api.mailtrap.io/api/send'
      : `https://sandbox.api.mailtrap.io/api/send/${config.EMAIL_MAILTRAP_TEST_INBOX_ID}`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${config.EMAIL_MAILTRAP_TOKEN}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          ...template,
          from: { name: 'Eino', email: config.EMAIL_SENDER },
          to: [{ email: recipient }],
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        Logger.error('Failed to send email', { status: response.status });
        return { success: false };
      }
      return { success: true };
    } catch {
      Logger.error('Failed to send email');
      return { success: false };
    }
  }

  if (config.NODE_ENV === 'development') {
    Logger.info(`Email to ${recipient}: ${template.subject}\n${template.text}`);
    return { success: true };
  }

  return { success: false };
};
