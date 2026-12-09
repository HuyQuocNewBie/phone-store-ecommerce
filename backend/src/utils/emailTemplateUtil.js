/**
 * Email Template Utility - Xây dựng HTML Template và Helper gửi Mail OTP SmartZone
 * Sử dụng Nodemailer với giao diện thương hiệu SmartZone sang trọng, hiện đại, hiển thị mã 6 số nổi bật
 */

const nodemailer = require('nodemailer');
const dotenv = require('dotenv');

dotenv.config();

// Cấu hình thông tin SMTP
const smtpUser = process.env.SMTP_USER || process.env.EMAIL_USER;
const smtpPass = process.env.SMTP_PASS || process.env.EMAIL_PASS;
const smtpHost = process.env.SMTP_HOST || process.env.EMAIL_HOST || 'smtp.gmail.com';
const smtpPort = Number(process.env.SMTP_PORT || process.env.EMAIL_PORT || 587);

let transporter = null;

/**
 * Khởi tạo hoặc lấy Transporter Nodemailer (Singleton)
 * @returns {nodemailer.Transporter|null}
 */
const getTransporter = () => {
  if (transporter) return transporter;

  if (smtpUser && smtpPass) {
    transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass
      },
      tls: {
        rejectUnauthorized: false
      }
    });
  }

  return transporter;
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Sinh chuỗi HTML email OTP SmartZone chuẩn Email Client (nested table + inline CSS + @media responsive)
 * @param {string|number} otp - Mã OTP xác thực
 * @param {object} [options] - Các tùy chọn bổ sung
 * @param {string} [options.title='Yêu cầu khôi phục mật khẩu'] - Tiêu đề nội dung
 * @param {string} [options.recipientName='Quý khách'] - Tên người nhận
 * @param {number} [options.expiresInMinutes=5] - Thời gian hết hạn (phút)
 * @param {string} [options.purpose='khôi phục mật khẩu tài khoản'] - Mục đích nhận OTP
 * @returns {string} Chuỗi HTML hoàn chỉnh
 */
const generateOtpEmailTemplate = (otp, options = {}) => {
  const {
    title = 'Yêu cầu khôi phục mật khẩu',
    recipientName = 'Quý khách',
    expiresInMinutes = 5,
    purpose = 'khôi phục mật khẩu tài khoản'
  } = options;

  const rawOtp = String(otp || '').trim();
  const safeOtp = escapeHtml(rawOtp);
  const safeTitle = escapeHtml(title);
  const safeRecipient = escapeHtml(recipientName);
  const safePurpose = escapeHtml(purpose);
  const currentYear = new Date().getFullYear();

  return `
<!DOCTYPE html>
<html lang="vi" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <title>${safeTitle} - SmartZone</title>
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; }
    body { margin: 0 !important; padding: 0 !important; width: 100% !important; background-color: #F6F8FB; }
    @media only screen and (max-width: 600px) {
      .email-outer { padding: 16px 10px !important; }
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 12px !important; }
      .email-header { padding: 20px 16px !important; }
      .email-body { padding: 22px 16px !important; }
      .email-footer { padding: 20px 16px !important; }
      .header-brand { font-size: 19px !important; }
      .header-badge { font-size: 11px !important; letter-spacing: 0.2px !important; }
      .otp-code-box { padding: 16px 12px !important; }
      .otp-code-value { font-size: 28px !important; letter-spacing: 6px !important; }
      .email-title { font-size: 20px !important; line-height: 28px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F6F8FB; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A;">

  <!-- Preheader -->
  <div style="display: none; font-size: 1px; color: #F6F8FB; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden;">
    Mã xác thực OTP SmartZone của bạn là ${safeOtp}. Mã có hiệu lực trong ${expiresInMinutes} phút.
  </div>

  <!-- Outer Wrapper -->
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F6F8FB;">
    <tr>
      <td align="center" class="email-outer" style="padding: 32px 16px;">

        <!-- Main Card Container (max-width: 600px) -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" class="email-container" style="max-width: 600px; background-color: #FFFFFF; border-radius: 14px; border: 1px solid #E2E8F0; overflow: hidden;">

          <!-- Brand Header -->
          <tr>
            <td class="email-header" style="background-color: #1D4ED8; padding: 28px 32px; text-align: left; border-bottom: 4px solid #1E3A8A;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td class="header-brand" style="font-size: 22px; font-weight: 800; letter-spacing: -0.3px; color: #FFFFFF; line-height: 28px; white-space: nowrap; padding-right: 12px;">
                    SmartZone
                  </td>
                  <td class="header-badge" align="right" style="font-size: 12px; font-weight: 600; color: #DBEAFE; text-transform: uppercase; letter-spacing: 0.4px; white-space: nowrap;">
                    Xác thực tài khoản
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding-top: 10px; font-size: 15px; line-height: 22px; color: #EFF6FF; font-weight: 500;">
                    ${safeTitle}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td class="email-body" style="padding: 32px 32px 28px 32px;">
              <h1 class="email-title" style="margin: 0 0 12px 0; font-size: 22px; line-height: 30px; font-weight: 700; color: #0F172A;">
                Xin chào ${safeRecipient},
              </h1>
              <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 24px; color: #475569;">
                Hệ thống <strong style="color: #0F172A;">SmartZone</strong> đã nhận được yêu cầu ${safePurpose}. Vui lòng nhập mã xác thực bên dưới để hoàn tất bước xác minh:
              </p>

              <!-- Dedicated OTP Code Box (Large & Easy to Copy) -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 0 0 24px 0;">
                <tr>
                  <td align="center" class="otp-code-box" style="background-color: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 12px; padding: 24px 20px;">
                    <div style="font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 12px;">
                      Mã xác thực OTP
                    </div>
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center">
                      <tr>
                        <td align="center" style="background-color: #FFFFFF; border: 2px solid #1D4ED8; border-radius: 10px; padding: 14px 28px;">
                          <span class="otp-code-value" style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, Courier, monospace; font-size: 34px; line-height: 40px; font-weight: 800; letter-spacing: 8px; color: #1E3A8A; display: inline-block; padding-left: 8px;">${safeOtp}</span>
                        </td>
                      </tr>
                    </table>
                    <div style="margin-top: 12px; font-size: 13px; line-height: 20px; color: #64748B;">
                      Chạm giữ hoặc chọn trực tiếp dãy số trên để sao chép nhanh
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Expiry Notice -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 0 0 16px 0;">
                <tr>
                  <td style="background-color: #EFF6FF; border: 1px solid #BFDBFE; border-radius: 8px; padding: 14px 16px;">
                    <p style="margin: 0; font-size: 13px; line-height: 21px; color: #1E3A8A;">
                      <strong>Thời hạn hiệu lực:</strong> Mã OTP có hiệu lực trong vòng <strong>${expiresInMinutes} phút</strong>. Bạn có thể yêu cầu gửi lại mã mới sau 60 giây nếu chưa nhận được.
                    </p>
                  </td>
                </tr>
              </table>

              <!-- Security Reminder -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 0 0 24px 0;">
                <tr>
                  <td style="background-color: #FFFBEB; border: 1px solid #FDE68A; border-radius: 8px; padding: 14px 16px;">
                    <p style="margin: 0 0 6px 0; font-size: 13px; font-weight: 700; color: #92400E;">
                      Lưu ý bảo mật tài khoản
                    </p>
                    <p style="margin: 0; font-size: 13px; line-height: 20px; color: #78350F;">
                      Không chia sẻ mã xác thực này với bất kỳ ai, kể cả nhân viên hỗ trợ. Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email để giữ an toàn cho tài khoản.
                    </p>
                  </td>
                </tr>
              </table>

              <p style="margin: 0; font-size: 14px; line-height: 22px; color: #475569;">
                Trân trọng,<br>
                <strong style="color: #0F172A;">Đội ngũ SmartZone</strong>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td class="email-footer" style="background-color: #F8FAFC; border-top: 1px solid #E2E8F0; padding: 22px 32px; text-align: center;">
              <p style="margin: 0 0 6px 0; font-size: 13px; font-weight: 700; color: #0F172A;">
                SmartZone — Hệ thống bán lẻ thiết bị công nghệ
              </p>
              <p style="margin: 0 0 4px 0; font-size: 12px; line-height: 19px; color: #64748B;">
                128 Nguyễn Trãi, Thanh Xuân, Hà Nội
              </p>
              <p style="margin: 0 0 12px 0; font-size: 12px; line-height: 19px; color: #64748B;">
                Hotline: <a href="tel:19006868" style="color: #1D4ED8; text-decoration: none; font-weight: 600;">1900 6868</a>
                &nbsp;|&nbsp;
                Email: <a href="mailto:cskh@smartzone.vn" style="color: #1D4ED8; text-decoration: none; font-weight: 600;">cskh@smartzone.vn</a>
              </p>
              <p style="margin: 0; font-size: 11px; line-height: 17px; color: #94A3B8; border-top: 1px solid #E2E8F0; padding-top: 12px;">
                © ${currentYear} SmartZone. Đây là email tự động từ hệ thống, vui lòng không trả lời trực tiếp email này.
              </p>
            </td>
          </tr>

        </table>

      </td>
    </tr>
  </table>

</body>
</html>
  `.trim();
};

/**
 * Helper gửi Email OTP qua Nodemailer với HTML Template SmartZone sang trọng
 * @param {string} email - Địa chỉ email người nhận
 * @param {string|number} otp - Mã OTP 6 chữ số
 * @param {object} [options={}] - Các tùy chỉnh (title, purpose, recipientName, subject, etc.)
 * @returns {Promise<{success: boolean, messageId?: string, error?: string}>}
 */
const sendOtpEmail = async (email, otp, options = {}) => {
  const targetEmail = String(email || '').trim().toLowerCase();
  const strOtp = String(otp || '').trim();

  if (!targetEmail || !strOtp) {
    console.error('[sendOtpEmail] Email hoặc mã OTP không hợp lệ:', { email, otp });
    return {
      success: false,
      error: 'Email hoặc mã OTP không hợp lệ'
    };
  }

  const {
    title = 'Yêu cầu khôi phục mật khẩu',
    subject = `[SmartZone] Mã OTP xác thực khôi phục mật khẩu: ${strOtp}`,
    recipientName = 'Quý khách',
    expiresInMinutes = 5,
    purpose = 'khôi phục mật khẩu tài khoản'
  } = options;

  const htmlContent = generateOtpEmailTemplate(strOtp, {
    title,
    recipientName,
    expiresInMinutes,
    purpose
  });

  console.log(`[SmartZone Mailer] Chuẩn bị gửi OTP email tới ${targetEmail} | OTP: ${strOtp}`);

  const activeTransporter = getTransporter();

  if (activeTransporter) {
    try {
      const info = await activeTransporter.sendMail({
        from: `"SmartZone Store" <${smtpUser}>`,
        to: targetEmail,
        subject,
        html: htmlContent
      });

      console.log(`[SmartZone Mailer] Gửi OTP email thành công tới ${targetEmail} (MessageId: ${info.messageId})`);
      return {
        success: true,
        messageId: info.messageId
      };
    } catch (error) {
      console.error(`[SmartZone Mailer] Lỗi gửi email tới ${targetEmail}:`, error.message);
      // Giữ cho luồng API không bị sập nếu SMTP chập chờn, log OTP để hỗ trợ debug
      return {
        success: false,
        error: error.message,
        fallbackOtp: strOtp
      };
    }
  } else {
    console.warn(`[SmartZone Mailer] Chưa cấu hình SMTP credentials trong .env. Log mã OTP phục vụ kiểm thử: ${strOtp}`);
    return {
      success: true,
      simulated: true,
      messageId: `simulated-${Date.now()}`
    };
  }
};

module.exports = {
  getTransporter,
  generateOtpEmailTemplate,
  sendOtpEmail
};

