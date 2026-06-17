import type { RuntimeConfig } from '../config/env.js';

export type PasswordResetEmail = {
  to: string;
  resetLink: string;
  expiresAt: Date;
};

export type EmailVerificationEmail = {
  to: string;
  verificationLink: string;
  expiresAt: Date;
};

export type EmailDeliveryResult = {
  debugLink: string | null;
};

export interface EmailService {
  sendVerificationEmail(message: EmailVerificationEmail): Promise<EmailDeliveryResult>;
  sendPasswordResetEmail(message: PasswordResetEmail): Promise<EmailDeliveryResult>;
}

export class ConsoleEmailService implements EmailService {
  async sendVerificationEmail(message: EmailVerificationEmail) {
    console.info(
      JSON.stringify({
        level: 'info',
        event: 'email_verification_sent',
        to: message.to,
        verification_link: message.verificationLink,
        expires_at: message.expiresAt.toISOString()
      })
    );

    return {
      debugLink: message.verificationLink
    };
  }

  async sendPasswordResetEmail(message: PasswordResetEmail) {
    console.info(
      JSON.stringify({
        level: 'info',
        event: 'password_reset_email_sent',
        to: message.to,
        reset_link: message.resetLink,
        expires_at: message.expiresAt.toISOString()
      })
    );

    return {
      debugLink: message.resetLink
    };
  }
}

export class NoopEmailService implements EmailService {
  async sendVerificationEmail() {
    return {
      debugLink: null
    };
  }

  async sendPasswordResetEmail() {
    return {
      debugLink: null
    };
  }
}

export function createEmailService(config: RuntimeConfig) {
  if (config.nodeEnv === 'production') {
    return new NoopEmailService();
  }

  return new ConsoleEmailService();
}
