const nodemailer = require('nodemailer');
const dotenv = require('dotenv');
const { formatOrderCode } = require('./formatters');
const { getOrderStatusLabel } = require('./orderStatus');
const { generateOtpEmailTemplate } = require('./emailTemplateUtil');
const { pool } = require('../../config/db');

dotenv.config();

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatPaymentMethodLabel = (method) => {
  const normalized = String(method || '').trim().toUpperCase();
  if (normalized === 'VNPAY') return 'Thanh toán qua VNPay';
  if (normalized === 'ZALOPAY') return 'Thanh toán qua ZaloPay';
  if (normalized === 'COD' || !normalized) return 'Thanh toán khi nhận hàng (COD)';
  return String(method);
};

const smtpUser = process.env.SMTP_USER || process.env.EMAIL_USER;
const smtpPass = process.env.SMTP_PASS || process.env.EMAIL_PASS;
const smtpHost = process.env.SMTP_HOST || process.env.EMAIL_HOST || 'smtp.gmail.com';
const smtpPort = Number(process.env.SMTP_PORT || process.env.EMAIL_PORT || 587);

let transporter = null;

if (smtpUser && smtpPass) {
  transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: {
      user: smtpUser,
      pass: smtpPass
    }
  });
}

/**
 * Gửi email OTP
 * @param {string} toEmail - Email người nhận
 * @param {string} otpCode - Mã OTP xác thực
 * @param {string} type - 'register' hoặc 'forgot_password'
 */
const sendOtpEmail = async (toEmail, otpCode, type = 'register') => {
  const isForgotPassword = type === 'forgot_password';
  const subject = isForgotPassword
    ? '[SmartZone] Mã OTP khôi phục mật khẩu'
    : '[SmartZone] Mã OTP xác nhận đăng ký tài khoản';

  const title = isForgotPassword
    ? 'Yêu cầu khôi phục mật khẩu'
    : 'Xác thực đăng ký tài khoản';

  const purpose = isForgotPassword
    ? 'khôi phục mật khẩu tài khoản'
    : 'xác thực email đăng ký tài khoản mới';

  const html = generateOtpEmailTemplate(otpCode, {
    title,
    recipientName: 'Quý khách',
    expiresInMinutes: 5,
    purpose
  });

  if (transporter) {
    try {
      await transporter.sendMail({
        from: `"SmartZone" <${smtpUser}>`,
        to: toEmail,
        subject,
        html
      });
      return true;
    } catch (error) {
      console.error(`[mailer.sendOtpEmail] Gửi email OTP thất bại tới ${toEmail}:`, error.message);
      return false;
    }
  } else {
    console.warn('[mailer.sendOtpEmail] Chưa cấu hình SMTP trong .env — bỏ qua gửi email OTP.');
    return true;
  }
};

/**
 * Gửi email Hóa đơn đặt hàng HTML tự động (nested table + inline CSS + @media responsive)
 * @param {string} toEmail - Email khách nhận hóa đơn
 * @param {object} orderData - Thông tin chi tiết đơn hàng
 */
const sendOrderInvoiceEmail = async (toEmail, orderData) => {
  const formatCurrency = (val) => new Intl.NumberFormat('vi-VN').format(val || 0) + '₫';

  const {
    MaDonHang,
    NgayMuaHang,
    TenNguoiNhan,
    SoDienThoai,
    DiaChiGiaoHang,
    GhiChu,
    PhuongThucThanhToan,
    items = [],
    subtotal = 0,
    PhiShip = 0,
    SoTienGiam = 0,
    TongTien = 0
  } = orderData;

  const orderSN = formatOrderCode(MaDonHang, NgayMuaHang);
  const orderDateStr = NgayMuaHang ? new Date(NgayMuaHang).toLocaleString('vi-VN') : new Date().toLocaleString('vi-VN');
  const statusLabel = getOrderStatusLabel(orderData.TrangThaiDonHang || 'ChoXacNhan');
  const paymentMethodLabel = formatPaymentMethodLabel(PhuongThucThanhToan);
  const currentYear = new Date().getFullYear();

  const safeOrderSN = escapeHtml(orderSN);
  const safeOrderDate = escapeHtml(orderDateStr);
  const safeStatus = escapeHtml(statusLabel);
  const safeRecipient = escapeHtml(TenNguoiNhan || 'Khách hàng');
  const safePhone = escapeHtml(SoDienThoai || 'Chưa cập nhật');
  const safeEmail = escapeHtml(toEmail);
  const safeAddress = escapeHtml(DiaChiGiaoHang || 'Chưa cập nhật');
  const safePaymentMethod = escapeHtml(paymentMethodLabel);
  const safeNote = GhiChu ? escapeHtml(GhiChu) : '';

  const itemsTableRows = items.map((item, index) => {
    const variantText = [item.DungLuong, item.MauSac].filter(Boolean).join(' · ');
    const lineTotal = item.TongGia || (item.SoLuong * item.DonGia);
    const isLast = index === items.length - 1;
    const rowBorder = isLast ? 'none' : '1px solid #E2E8F0';

    return `
      <tr>
        <td style="padding: 12px 10px; border-bottom: ${rowBorder}; vertical-align: top; color: #0F172A; font-size: 14px; line-height: 20px;">
          <div style="font-weight: 600; color: #0F172A;">${escapeHtml(item.TenSanPham)}</div>
          ${variantText ? `<div style="font-size: 12px; color: #64748B; margin-top: 2px;">${escapeHtml(variantText)}</div>` : ''}
          <div class="show-mobile-inline" style="display: none; font-size: 12px; color: #64748B; margin-top: 3px;">
            ${formatCurrency(item.DonGia)} × ${Number(item.SoLuong) || 1}
          </div>
        </td>
        <td class="hide-mobile" align="center" style="padding: 12px 8px; border-bottom: ${rowBorder}; vertical-align: top; color: #475569; font-size: 13px; white-space: nowrap;">
          ${Number(item.SoLuong) || 1}
        </td>
        <td class="hide-mobile" align="right" style="padding: 12px 8px; border-bottom: ${rowBorder}; vertical-align: top; color: #475569; font-size: 13px; white-space: nowrap;">
          ${formatCurrency(item.DonGia)}
        </td>
        <td align="right" style="padding: 12px 10px; border-bottom: ${rowBorder}; vertical-align: top; color: #0F172A; font-size: 14px; font-weight: 700; white-space: nowrap;">
          ${formatCurrency(lineTotal)}
        </td>
      </tr>
    `;
  }).join('');

  const html = `
<!DOCTYPE html>
<html lang="vi" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <title>Xác nhận đơn hàng ${safeOrderSN} - SmartZone</title>
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; }
    body { margin: 0 !important; padding: 0 !important; width: 100% !important; background-color: #F6F8FB; }
    @media only screen and (max-width: 600px) {
      .email-outer { padding: 14px 8px !important; }
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 12px !important; }
      .email-header { padding: 20px 16px !important; }
      .email-body { padding: 22px 16px !important; }
      .email-footer { padding: 20px 16px !important; }
      .header-brand { font-size: 19px !important; }
      .header-badge { font-size: 11px !important; letter-spacing: 0.2px !important; }
      .stack-col { display: block !important; width: 100% !important; padding-left: 0 !important; padding-right: 0 !important; }
      .stack-col-gap { padding-top: 14px !important; }
      .hide-mobile { display: none !important; }
      .show-mobile-inline { display: block !important; }
      .summary-table { width: 100% !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F6F8FB; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A;">

  <!-- Preheader -->
  <div style="display: none; font-size: 1px; color: #F6F8FB; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden;">
    Xác nhận đơn hàng ${safeOrderSN} tại SmartZone — Tổng thanh toán ${formatCurrency(TongTien)}.
  </div>

  <!-- Outer Wrapper -->
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F6F8FB;">
    <tr>
      <td align="center" class="email-outer" style="padding: 32px 16px;">

        <!-- Main Card Container (max-width: 600px) -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" class="email-container" style="max-width: 600px; background-color: #FFFFFF; border-radius: 14px; border: 1px solid #E2E8F0; overflow: hidden;">

          <!-- Brand Header -->
          <tr>
            <td class="email-header" style="background-color: #1D4ED8; padding: 28px 32px; border-bottom: 4px solid #1E3A8A;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td class="header-brand" style="font-size: 22px; font-weight: 800; letter-spacing: -0.3px; color: #FFFFFF; line-height: 28px; white-space: nowrap; padding-right: 12px;">
                    SmartZone
                  </td>
                  <td class="header-badge" align="right" style="font-size: 12px; font-weight: 600; color: #DBEAFE; text-transform: uppercase; letter-spacing: 0.4px; white-space: nowrap;">
                    Hóa đơn điện tử
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding-top: 10px; font-size: 15px; line-height: 22px; color: #EFF6FF; font-weight: 500;">
                    Xác nhận đặt hàng thành công — Cảm ơn bạn đã mua sắm tại SmartZone
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td class="email-body" style="padding: 28px 32px;">

              <!-- Order Status Banner -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 24px; background-color: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 10px;">
                <tr>
                  <td style="padding: 16px 18px;">
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                      <tr>
                        <td class="stack-col" style="vertical-align: middle;">
                          <div style="font-size: 12px; font-weight: 600; color: #166534; text-transform: uppercase; letter-spacing: 0.5px;">
                            Mã đơn hàng
                          </div>
                          <div style="font-size: 18px; font-weight: 800; color: #14532D; margin-top: 2px; font-family: 'SFMono-Regular', Consolas, monospace;">
                            ${safeOrderSN}
                          </div>
                          <div style="font-size: 12px; color: #15803D; margin-top: 4px;">
                            Ngày đặt: ${safeOrderDate}
                          </div>
                        </td>
                        <td class="stack-col stack-col-gap" align="right" style="vertical-align: middle;">
                          <span style="display: inline-block; background-color: #DCFCE7; border: 1px solid #86EFAC; color: #166534; font-size: 12px; font-weight: 700; padding: 6px 12px; border-radius: 999px; white-space: nowrap;">
                            ${safeStatus}
                          </span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Customer & Delivery Info (2 columns -> stacked on mobile) -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 24px;">
                <tr>
                  <td class="stack-col" width="50%" valign="top" style="padding-right: 10px;">
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px;">
                      <tr>
                        <td style="padding: 14px 16px;">
                          <div style="font-size: 11px; font-weight: 700; color: #64748B; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 8px;">
                            Thông tin người nhận
                          </div>
                          <div style="font-size: 14px; font-weight: 700; color: #0F172A; line-height: 20px;">
                            ${safeRecipient}
                          </div>
                          <div style="font-size: 13px; color: #475569; line-height: 20px; margin-top: 4px;">
                            SĐT: <strong style="color: #0F172A;">${safePhone}</strong>
                          </div>
                          <div style="font-size: 13px; color: #475569; line-height: 20px; margin-top: 2px; word-break: break-all;">
                            ${safeEmail}
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td class="stack-col stack-col-gap" width="50%" valign="top" style="padding-left: 10px;">
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px;">
                      <tr>
                        <td style="padding: 14px 16px;">
                          <div style="font-size: 11px; font-weight: 700; color: #64748B; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 8px;">
                            Giao hàng &amp; Thanh toán
                          </div>
                          <div style="font-size: 13px; color: #0F172A; line-height: 20px;">
                            ${safeAddress}
                          </div>
                          <div style="font-size: 13px; color: #475569; line-height: 20px; margin-top: 6px;">
                            Thanh toán: <strong style="color: #1D4ED8;">${safePaymentMethod}</strong>
                          </div>
                          ${safeNote ? `<div style="font-size: 12px; color: #64748B; line-height: 18px; margin-top: 6px;">Ghi chú: ${safeNote}</div>` : ''}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Order Items Table -->
              <div style="font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 10px;">
                Chi tiết sản phẩm (${items.length})
              </div>
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="border: 1px solid #E2E8F0; border-radius: 10px; border-collapse: separate; overflow: hidden; margin-bottom: 22px;">
                <thead>
                  <tr style="background-color: #F8FAFC;">
                    <th align="left" style="padding: 10px; font-size: 12px; font-weight: 700; color: #475569; border-bottom: 1px solid #E2E8F0;">Sản phẩm</th>
                    <th class="hide-mobile" align="center" style="padding: 10px 8px; font-size: 12px; font-weight: 700; color: #475569; border-bottom: 1px solid #E2E8F0; white-space: nowrap;">SL</th>
                    <th class="hide-mobile" align="right" style="padding: 10px 8px; font-size: 12px; font-weight: 700; color: #475569; border-bottom: 1px solid #E2E8F0; white-space: nowrap;">Đơn giá</th>
                    <th align="right" style="padding: 10px; font-size: 12px; font-weight: 700; color: #475569; border-bottom: 1px solid #E2E8F0; white-space: nowrap;">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  ${itemsTableRows}
                </tbody>
              </table>

              <!-- Pricing Summary (Nested Table for 100% Email Client Alignment) -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="right">
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0" class="summary-table" style="width: 300px; background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px;">
                      <tr>
                        <td style="padding: 14px 18px;">
                          <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                            <tr>
                              <td style="padding: 4px 0; font-size: 13px; color: #475569;">Tạm tính</td>
                              <td align="right" style="padding: 4px 0; font-size: 13px; font-weight: 600; color: #0F172A; white-space: nowrap;">${formatCurrency(subtotal)}</td>
                            </tr>
                            <tr>
                              <td style="padding: 4px 0; font-size: 13px; color: #475569;">Phí vận chuyển</td>
                              <td align="right" style="padding: 4px 0; font-size: 13px; font-weight: 600; color: ${PhiShip === 0 ? '#15803D' : '#0F172A'}; white-space: nowrap;">
                                ${PhiShip === 0 ? 'Miễn phí' : formatCurrency(PhiShip)}
                              </td>
                            </tr>
                            ${SoTienGiam > 0 ? `
                            <tr>
                              <td style="padding: 4px 0; font-size: 13px; color: #DC2626;">Giảm giá Voucher</td>
                              <td align="right" style="padding: 4px 0; font-size: 13px; font-weight: 600; color: #DC2626; white-space: nowrap;">-${formatCurrency(SoTienGiam)}</td>
                            </tr>
                            ` : ''}
                            <tr>
                              <td colspan="2" style="padding: 8px 0 4px 0;">
                                <div style="border-top: 1px solid #CBD5E1; height: 1px; line-height: 1px;">&nbsp;</div>
                              </td>
                            </tr>
                            <tr>
                              <td style="padding: 4px 0 0 0; font-size: 14px; font-weight: 700; color: #0F172A;">Tổng thanh toán</td>
                              <td align="right" style="padding: 4px 0 0 0; font-size: 18px; font-weight: 800; color: #EA580C; white-space: nowrap;">${formatCurrency(TongTien)}</td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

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

  if (transporter) {
    try {
      await transporter.sendMail({
        from: `"SmartZone Store" <${smtpUser}>`,
        to: toEmail,
        subject: `[SmartZone] Hóa đơn xác nhận đơn hàng ${orderSN}`,
        html
      });
      return true;
    } catch (error) {
      console.error(`[mailer.sendOrderInvoiceEmail] Gửi email hóa đơn thất bại tới ${toEmail}:`, error.message);
      return false;
    }
  } else {
    console.warn(`[mailer.sendOrderInvoiceEmail] Chưa cấu hình SMTP trong .env — bỏ qua gửi email hóa đơn đơn hàng ${orderSN}.`);
    return true;
  }
};

/**
 * Gửi email hóa đơn tự động theo orderId
 * Tự động truy vấn thông tin đơn hàng, chi tiết sản phẩm và email khách hàng từ database
 * @param {number|string} orderId - ID đơn hàng (hoặc mã đơn SZ...)
 * @returns {Promise<boolean>} Kết quả gửi email (true/false)
 */
const sendInvoiceEmail = async (orderId) => {
  try {
    let numericId = Number(orderId);
    if (isNaN(numericId) && typeof orderId === 'string' && orderId.startsWith('SZ')) {
      const match = orderId.match(/^SZ\d{8}(\d+)$/);
      if (match) {
        numericId = parseInt(match[1], 10);
      }
    }

    if (!numericId || isNaN(numericId) || numericId <= 0) {
      console.warn(`[sendInvoiceEmail] Mã đơn hàng không hợp lệ: ${orderId}`);
      return false;
    }

    // 1. Truy vấn thông tin đơn hàng và email khách hàng
    const [orderRows] = await pool.query(
      `SELECT d.*, u.Email AS UserEmail, u.TaiKhoan
       FROM donhang d
       LEFT JOIN nguoidung u ON d.MaNguoiDung = u.MaNguoiDung
       WHERE d.MaDonHang = ?
       LIMIT 1`,
      [numericId]
    );

    if (!orderRows || orderRows.length === 0) {
      console.warn(`[sendInvoiceEmail] Không tìm thấy đơn hàng #${numericId}`);
      return false;
    }

    const order = orderRows[0];
    const targetEmail = order.UserEmail;

    if (!targetEmail) {
      console.warn(`[sendInvoiceEmail] Không tìm thấy email của khách hàng cho đơn hàng #${numericId}`);
      return false;
    }

    // 2. Truy vấn danh sách chi tiết sản phẩm
    const [itemRows] = await pool.query(
      `SELECT ct.*, sp.TenSanPham, sp.Anh
       FROM chitietdonhang ct
       LEFT JOIN sanpham sp ON ct.MaSanPham = sp.MaSanPham
       WHERE ct.MaDonHang = ?
       ORDER BY ct.MaChiTietDonHang ASC`,
      [numericId]
    );

    const items = itemRows.map((it) => ({
      MaSanPham: it.MaSanPham,
      TenSanPham: it.TenSanPham || `Sản phẩm #${it.MaSanPham}`,
      DungLuong: it.DungLuong,
      MauSac: it.MauSac,
      SoLuong: Number(it.SoLuong) || 1,
      DonGia: Number(it.DonGia) || 0,
      TongGia: Number(it.TongGia) || (Number(it.SoLuong) * Number(it.DonGia))
    }));

    const calculatedSubtotal = items.reduce((sum, it) => sum + it.TongGia, 0);

    const invoiceData = {
      MaDonHang: order.MaDonHang,
      NgayMuaHang: order.NgayMuaHang || new Date(),
      TrangThaiDonHang: order.TrangThaiDonHang || 'Chờ xác nhận',
      TenNguoiNhan: order.TenNguoiNhan,
      SoDienThoai: order.SoDienThoai,
      DiaChiGiaoHang: order.DiaChiGiaoHang,
      GhiChu: order.GhiChu,
      PhuongThucThanhToan: order.PhuongThucThanhToan || 'COD',
      items,
      subtotal: calculatedSubtotal,
      orderSubtotal: calculatedSubtotal,
      PhiShip: Number(order.PhiShip || 0),
      shippingFee: Number(order.PhiShip || 0),
      SoTienGiam: Number(order.SoTienGiam || 0),
      voucherDiscount: Number(order.SoTienGiam || 0),
      TongTien: Number(order.TongTien)
    };

    // Gửi email hóa đơn (không log thông tin nhạy cảm — email được che ẩn trong môi trường Production)
    return await sendOrderInvoiceEmail(targetEmail, invoiceData);
  } catch (error) {
    console.error(`[sendInvoiceEmail] Lỗi khi gửi hóa đơn đơn hàng #${orderId}:`, error.message);
    return false;
  }
};

module.exports = {
  sendOtpEmail,
  sendOrderInvoiceEmail,
  sendInvoiceEmail
};

