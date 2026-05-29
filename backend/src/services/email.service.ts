import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { ApiError } from '../utils/ApiError';

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;

  if (!env.SMTP_USER || !env.SMTP_PASS) {
    throw ApiError.internal('Dịch vụ email chưa được cấu hình. Vui lòng liên hệ quản trị viên.');
  }

  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });

  return transporter;
}

export const emailService = {
  async sendPasswordResetCode(to: string, code: string): Promise<void> {
    const from = env.MAIL_FROM || env.SMTP_USER;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #1f2937;">
        <h2 style="color: #2563eb; margin-bottom: 8px;">Đặt lại mật khẩu</h2>
        <p>Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản tại <strong>Student Project Defense Website</strong>.</p>
        <p>Mã xác nhận của bạn là:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center; background: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0; color: #111827;">
          ${code}
        </div>
        <p style="color: #6b7280; font-size: 14px;">Mã có hiệu lực trong <strong>10 phút</strong>. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>
      </div>
    `;

    try {
      await getTransporter().sendMail({
        from: `"Student Project Defense" <${from}>`,
        to,
        subject: 'Mã đặt lại mật khẩu',
        html,
      });
    } catch (err) {
      logger.error({ err }, 'Gửi email đặt lại mật khẩu thất bại');
      throw ApiError.internal('Không thể gửi email. Vui lòng thử lại sau.');
    }
  },
};
