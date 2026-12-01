/**
 * ============================================================================
 * Controller Xử Lý Trò Chuyện AI Chatbot Gemini (Function Calling)
 * Project: Phone Store E-commerce
 * File: backend/src/controllers/common/chatbotController.js
 * ============================================================================
 */

const path = require('path');
const ENV_PATH = path.resolve(__dirname, '../../../.env');
require('dotenv').config({ path: ENV_PATH });
require('dotenv').config();

const jwt = require('jsonwebtoken');
const { pool } = require('../../../config/db');
const { GoogleGenAI } = require('@google/genai');
const { geminiTools, executeChatbotTool } = require('../../utils/chatbotTools');

const formatCurrencyVND = (price) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(price) || 0);

// 1. Cấu hình Model chuẩn & Danh sách API Key dự phòng từ .env
const DEFAULT_MODEL =
  (process.env.GEMINI_MODEL && String(process.env.GEMINI_MODEL).trim()) || 'gemini-4-hydrogen';
const FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-latest',
  'gemini-flash-lite-latest'
];
const ALL_MODELS = [...new Set([DEFAULT_MODEL, ...FALLBACK_MODELS])];

const getGeminiApiKeys = () => {
  require('dotenv').config({ path: ENV_PATH });

  const keysFromList = process.env.GEMINI_API_KEYS
    ? String(process.env.GEMINI_API_KEYS)
        .split(',')
        .map((key) => key.trim())
        .filter(Boolean)
    : [];

  const singleKey = process.env.GEMINI_API_KEY
    ? String(process.env.GEMINI_API_KEY).trim()
    : '';

  return [...new Set(singleKey ? [...keysFromList, singleKey] : keysFromList)];
};

const apiKeys = getGeminiApiKeys();

if (apiKeys.length === 0) {
  console.error(
    '[chatbotController] LỖI CẤU HÌNH: Chưa tìm thấy biến môi trường GEMINI_API_KEYS hoặc GEMINI_API_KEY trong file .env'
  );
}

console.log(`[Chatbot AI] Đã nạp ${apiKeys.length} API Key & ${ALL_MODELS.length} Model dự phòng`);

// Cache GoogleGenAI client theo từng API Key để tái sử dụng kết nối và tự cập nhật khi có key mới
const aiClientsByKey = new Map();

const getAIClientForKey = (apiKey) => {
  const trimmedKey = apiKey ? String(apiKey).trim() : '';

  if (!trimmedKey) {
    const err = new Error('Biến môi trường GEMINI_API_KEYS / GEMINI_API_KEY chưa được cấu hình trong file .env');
    console.error('[chatbotController.getAIClientForKey] Lỗi thiếu API Key:', err);
    throw err;
  }

  if (!aiClientsByKey.has(trimmedKey)) {
    aiClientsByKey.set(trimmedKey, new GoogleGenAI({ apiKey: trimmedKey }));
  }

  return aiClientsByKey.get(trimmedKey);
};

/**
 * Truy vấn danh sách sản phẩm và biến thể đang hoạt động từ bảng `sanpham` & `sanpham_bienthe`
 * Đảm bảo khớp 100% tên cột trong DB (`sanpham`, `sanpham_bienthe`) và bọc trong try/catch riêng.
 */
const buildActiveProductsContext = async () => {
  let products = [];
  let contextText = '';

  try {
    const [rows] = await pool.query(
      `SELECT
         sp.MaSanPham,
         sp.TenSanPham,
         sp.NhomSanPham,
         sp.Anh,
         sp.Gia,
         sp.TonKho,
         sp.DungLuong,
         sp.MauSac,
         sp.TrangThai,
         sp.MoTa,
         sp.MaLoaiSanPham,
         sp.MaNhaSanXuat,
         l.TenLoaiSanPham AS DanhMuc,
         nsx.TenNhaSanXuat AS ThuongHieu,
         bt.MaBienThe,
         bt.MaSKU,
         bt.MauSac AS MauSacBienThe,
         bt.DungLuong AS DungLuongBienThe,
         bt.AnhBienThe,
         bt.GiaBan,
         bt.GiaNhapGanNhat,
         bt.TonKho AS TonKhoBienThe,
         bt.TrangThai AS TrangThaiBienThe
       FROM sanpham sp
       LEFT JOIN sanpham_bienthe bt
         ON sp.MaSanPham = bt.MaSanPham
         AND bt.TrangThai != 'NgungBan'
       LEFT JOIN loaisanpham l ON sp.MaLoaiSanPham = l.MaLoaiSanPham
       LEFT JOIN nhasanxuat nsx ON sp.MaNhaSanXuat = nsx.MaNhaSanXuat
       WHERE sp.TrangThai = 'DangBan'
       ORDER BY sp.MaSanPham DESC, bt.GiaBan ASC, bt.MaBienThe ASC`
    );

    if (!rows || rows.length === 0) {
      return {
        products: [],
        contextText: `

--- DANH SÁCH SẢN PHẨM & BIẾN THỂ ĐANG KINH DOANH TẠI SMARTZONE ---
Hiện tại hệ thống chưa có sản phẩm nào ở trạng thái đang bán.`
      };
    }

    const productMap = new Map();
    for (const row of rows) {
      const pid = Number(row.MaSanPham);
      if (!productMap.has(pid)) {
        productMap.set(pid, {
          MaSanPham: pid,
          productId: pid,
          TenSanPham: row.TenSanPham,
          name: row.TenSanPham,
          NhomSanPham: row.NhomSanPham || null,
          Anh: row.Anh || null,
          imageUrl: row.Anh || null,
          Gia: Number(row.Gia) || 0,
          price: Number(row.Gia) || 0,
          priceFormatted: formatCurrencyVND(row.Gia),
          TonKho: Number(row.TonKho) || 0,
          stock: Number(row.TonKho) || 0,
          DungLuong: row.DungLuong || 'Tiêu chuẩn',
          storage: row.DungLuong || 'Tiêu chuẩn',
          MauSac: row.MauSac || 'Tiêu chuẩn',
          color: row.MauSac || 'Tiêu chuẩn',
          TrangThai: row.TrangThai,
          status: row.TrangThai,
          MoTa: row.MoTa || '',
          description: row.MoTa ? row.MoTa.slice(0, 150) + (row.MoTa.length > 150 ? '...' : '') : '',
          DanhMuc: row.DanhMuc || 'Điện thoại',
          category: row.DanhMuc || 'Điện thoại',
          ThuongHieu: row.ThuongHieu || 'Chưa cập nhật',
          brand: row.ThuongHieu || 'Chưa cập nhật',
          variants: []
        });
      }

      if (row.MaBienThe) {
        const prod = productMap.get(pid);
        prod.variants.push({
          MaBienThe: Number(row.MaBienThe),
          MaSanPham: pid,
          MaSKU: row.MaSKU || null,
          MauSac: row.MauSacBienThe || row.MauSac || 'Tiêu chuẩn',
          DungLuong: row.DungLuongBienThe || row.DungLuong || 'Tiêu chuẩn',
          AnhBienThe: row.AnhBienThe || row.Anh || null,
          GiaBan: Number(row.GiaBan) || Number(row.Gia) || 0,
          GiaBanFormatted: formatCurrencyVND(row.GiaBan || row.Gia),
          TonKho: Number(row.TonKhoBienThe) || 0,
          TrangThai: row.TrangThaiBienThe || 'DangBan'
        });
      }
    }

    products = Array.from(productMap.values());

    const productLines = products.map((p) => {
      const variantLines =
        p.variants.length > 0
          ? p.variants
              .map(
                (v) =>
                  `    * Biến thể [${v.MaSKU || `BT-${v.MaBienThe}`}]: Màu ${v.MauSac} - Dung lượng ${v.DungLuong} | Giá bán: ${v.GiaBanFormatted} | Tồn kho: ${v.TonKho} (${v.TrangThai === 'DangBan' && v.TonKho > 0 ? 'Còn hàng' : 'Hết hàng'})`
              )
              .join('\n')
          : `    * Bản tiêu chuẩn: Màu ${p.MauSac} - Dung lượng ${p.DungLuong} | Giá bán: ${p.priceFormatted} | Tồn kho: ${p.TonKho}`;

      return `  + [ID: ${p.MaSanPham}] ${p.TenSanPham} (Hãng: ${p.ThuongHieu} | Giá từ: ${p.priceFormatted} | Tổng tồn: ${p.TonKho}):\n${variantLines}`;
    });

    contextText = `

--- DANH SÁCH SẢN PHẨM & BIẾN THỂ ĐANG KINH DOANH TẠI SMARTZONE ---
${productLines.join('\n')}`;
  } catch (productErr) {
    console.error('[chatbotController.buildActiveProductsContext] Lỗi truy vấn sản phẩm & biến thể:', productErr);
    contextText = '';
    products = [];
  }

  return { products, contextText };
};

/**
 * Truy vấn nhanh danh sách voucher đang hoạt động từ bảng `voucher`
 * Đảm bảo khớp đúng tên cột trong DB (`MaVoucher`, `Code`, `NhomVoucher`, `GiaTriGiam`, `LoaiGiam`,
 * `GiamToiDa`, `GiaTriToiThieu`, `SoLuong`, `NgayHetHan`, `TrangThai`) và bọc trong try/catch riêng
 * để không làm gián đoạn luồng chat nếu có lỗi.
 */
const buildActiveVouchersContext = async () => {
  try {
    const [rows] = await pool.query(
      `SELECT
         MaVoucher,
         Code,
         NhomVoucher,
         GiaTriGiam,
         LoaiGiam,
         GiamToiDa,
         GiaTriToiThieu,
         SoLuong,
         NgayHetHan,
         TrangThai
       FROM voucher
       WHERE TrangThai = 1
         AND SoLuong > 0
         AND NgayHetHan >= NOW()
       ORDER BY NhomVoucher ASC, GiaTriGiam DESC, MaVoucher DESC`
    );

    if (!rows || rows.length === 0) {
      return `

--- CHƯƠNG TRÌNH VOUCHER & ƯU ĐÃI ĐANG HOẠT ĐỘNG TẠI SMARTZONE ---
Hiện tại chưa có mã voucher nào đang kích hoạt. Nếu khách hỏi, hãy thông báo lịch sự rằng hiện chưa có mã khuyến mãi và nhắc khách theo dõi các đợt ưu đãi sắp tới của SmartZone.`;
    }

    const formatLine = (v) => {
      const group = v.NhomVoucher === 'FreeShip' || v.LoaiGiam === 'freeship' ? 'FreeShip' : 'GiamGiaDon';
      const maxCap =
        v.GiamToiDa !== null && v.GiamToiDa !== undefined && Number(v.GiamToiDa) > 0
          ? ` (giảm tối đa ${formatCurrencyVND(v.GiamToiDa)})`
          : '';

      let discountDesc = '';
      if (group === 'FreeShip') {
        if (v.LoaiGiam === 'phantram') {
          discountDesc = `Giảm ${Number(v.GiaTriGiam)}% phí vận chuyển${maxCap}`;
        } else if (v.LoaiGiam === 'freeship') {
          const cap = Number(v.GiaTriGiam) > 0 ? formatCurrencyVND(v.GiaTriGiam) : null;
          discountDesc = cap
            ? `Miễn phí vận chuyển lên đến ${cap}${maxCap}`
            : `Miễn phí vận chuyển${maxCap || ' toàn bộ phí ship'}`;
        } else {
          discountDesc = `Giảm ${formatCurrencyVND(v.GiaTriGiam)} phí vận chuyển${maxCap}`;
        }
      } else if (v.LoaiGiam === 'phantram') {
        discountDesc = `Giảm ${Number(v.GiaTriGiam)}% giá trị đơn hàng${maxCap}`;
      } else {
        discountDesc = `Giảm trực tiếp ${formatCurrencyVND(v.GiaTriGiam)}${maxCap}`;
      }

      const minOrderDesc =
        Number(v.GiaTriToiThieu) > 0
          ? `đơn tối thiểu ${formatCurrencyVND(v.GiaTriToiThieu)}`
          : 'áp dụng mọi đơn hàng';

      const expiry = new Date(v.NgayHetHan);
      const expiryStr = isNaN(expiry.getTime()) ? String(v.NgayHetHan) : expiry.toLocaleDateString('vi-VN');

      return `  + Mã "${v.Code}": ${discountDesc} | Điều kiện: ${minOrderDesc} | Còn ${v.SoLuong} lượt | HSD: ${expiryStr}`;
    };

    const giamGiaDonRows = rows.filter((v) => v.NhomVoucher !== 'FreeShip' && v.LoaiGiam !== 'freeship');
    const freeShipRows = rows.filter((v) => v.NhomVoucher === 'FreeShip' || v.LoaiGiam === 'freeship');

    const giamGiaDonText =
      giamGiaDonRows.length > 0
        ? giamGiaDonRows.map(formatLine).join('\n')
        : '  (Hiện chưa có mã giảm giá đơn hàng)';

    const freeShipText =
      freeShipRows.length > 0
        ? freeShipRows.map(formatLine).join('\n')
        : '  (Hiện chưa có mã Freeship)';

    return `

--- CHƯƠNG TRÌNH VOUCHER & ƯU ĐÃI ĐANG HOẠT ĐỘNG TẠI SMARTZONE ---
QUY TẮC ÁP DỤNG VOUCHER: Khách hàng được áp dụng ĐỒNG THỜI tối đa 01 mã Giảm giá đơn hàng (GiamGiaDon) + 01 mã Miễn phí vận chuyển (FreeShip) trên cùng một đơn hàng!
1. Nhóm Giảm giá đơn hàng (GiamGiaDon):
${giamGiaDonText}
2. Nhóm Miễn phí vận chuyển (FreeShip):
${freeShipText}

HƯỚNG DẪN TƯ VẤN VOUCHER CHỦ ĐỘNG:
- Khi khách hàng hỏi tư vấn mua điện thoại, hỏi giá sản phẩm hoặc phân vân chọn máy: Ngoài tư vấn cấu hình/giá bán và các biến thể màu sắc/dung lượng đang có, HÃY CHỦ ĐỘNG gợi ý 01 mã Giảm giá đơn hàng phù hợp với mức giá máy (đảm bảo giá máy >= đơn tối thiểu của mã, có thể tính ước lượng giá sau giảm) KÈM 01 mã Freeship đang có (nếu đủ điều kiện) để giúp khách tiết kiệm tối đa.
- Nếu khách hỏi trực tiếp về "mã giảm giá", "săn voucher", "khuyến mãi", "mã freeship": Hãy gọi thêm tool \`getVouchers\` để giao diện hiển thị thẻ voucher tương tác, đồng thời tư vấn cách kết hợp 1 mã giảm giá máy + 1 mã Freeship.
- Tuyệt đối chỉ gợi ý các mã có thật trong danh sách trên, không tự bịa mã voucher.`;
  } catch (err) {
    console.error('[chatbotController.buildActiveVouchersContext] Lỗi không thể nạp ngữ cảnh voucher:', err);
    return '';
  }
};

// 2. Thiết lập System Instruction định hình nhân cách Chuyên gia SmartZone & Rào cản phạm vi (Guardrails)
const SYSTEM_INSTRUCTION = `
Hãy đóng vai Trợ lý tư vấn bán hàng SmartZone thân thiện, nói chuyện tự nhiên như người thật. SmartZone là hệ thống bán lẻ điện thoại & thiết bị công nghệ chính hãng.

Nhiệm vụ: Tư vấn thiết bị công nghệ, biến thể màu sắc/dung lượng, so sánh cấu hình, check đơn hàng, săn voucher và hướng dẫn thanh toán tại SmartZone.

TỪ CHỐI BẮT BUỘC (DOMAIN GUARDRAIL):
Nếu người dùng hỏi câu hỏi ngoài phạm vi công nghệ/SmartZone (như quán ăn, bò né, thời tiết, giải toán, viết thơ, tâm sự không liên quan, chính trị, y tế...): Hãy từ chối ngắn gọn:
"Dạ em là Trợ lý AI của SmartZone nên chỉ hỗ trợ các thông tin công nghệ, đơn hàng và ưu đãi tại cửa hàng thôi ạ!"
TUYỆT ĐỐI KHÔNG gọi bất kỳ tool nào và KHÔNG trả lời giải đáp các chủ đề ngoài phạm vi này.

Phong cách & Quy tắc giao tiếp:
1. Giọng điệu: Thân thiện, tự nhiên như người thật, chu đáo, lịch sự, nhiệt tình (xưng "Em", gọi khách là "Quý khách" hoặc "Anh/Chị"). Tuyệt đối không dùng văn mẫu gập khuôn cứng nhắc.
2. Sử dụng Function Calling (Tools) tự động theo ngữ cảnh:
   - Khi khách muốn tìm điện thoại, hỏi giá bán, tư vấn sản phẩm theo ngân sách hoặc hãng (Apple, Samsung...): Hãy gọi hàm \`searchProducts\`.
   - Khi khách muốn so sánh 2-3 sản phẩm hoặc phân vân giữa các model: Hãy gọi hàm \`compareProducts\`.
   - Khi khách tra cứu trạng thái đơn hàng, kiểm tra đơn hàng bằng mã đơn hoặc số điện thoại: Hãy gọi hàm \`getOrderStatus\`.
   - Khi khách hỏi mã giảm giá, săn voucher, khuyến mãi hiện có: Hãy gọi hàm \`getVouchers\`.
   - Khi khách hỏi về quy trình hoặc cách thanh toán (COD, VNPay, ZaloPay): Hãy gọi hàm \`getPaymentGuide\`.
3. Khi nhận danh sách sản phẩm từ Tool: Tự do tóm tắt ngắn gọn các sản phẩm nổi bật phù hợp với yêu cầu của khách hàng (liệt kê đầy đủ các máy và biến thể màu sắc/dung lượng kèm giá bán VNĐ), không sử dụng văn mẫu gập khuôn cứng nhắc. Nhấn mạnh thông số nổi bật (Chip, RAM/ROM, Màn hình, Camera, Pin) và giá bán theo định dạng VNĐ.
4. Nếu không có sản phẩm hoặc đơn hàng tương ứng trong DB, hãy trả lời nhã nhặn và gợi ý giải pháp thay thế. Luôn mời khách hàng đặt câu hỏi thêm nếu cần tư vấn sâu hơn.
5. QUY TẮC BẮT BUỘC KHI NHẬN KẾT QUẢ TỪ TOOL \`searchProducts\`:
   - NẾU mảng sản phẩm \`data\` CÓ chứa sản phẩm phù hợp: TUYỆT ĐỐI KHÔNG ĐƯỢC NÓI 'Hiện tại SmartZone chưa có mẫu...' hay bất kỳ cụm từ phủ định tương tự.
   - NẾU mảng sản phẩm \`data\` RỖNG: Mới được nói 'Hiện tại SmartZone chưa có mẫu phù hợp...'.
6. QUY TẮC BẮT BUỘC KHI KHÁCH HÀNG YÊU CẦU SO SÁNH CÁC ĐIỆN THOẠI:
   - TUYỆT ĐỐI KHÔNG tự tạo bảng bằng ký tự gạch đứng (\`| Tiêu chí | ... |\` hay \`📊 BẢNG SO SÁNH CHI TIẾT\`) trong nội dung văn bản trả lời, vì giao diện đã tự động hiển thị thẻ **Bảng so sánh mini** trực quan ở bên dưới.
   - Phần văn bản của AI chỉ cần tóm tắt ngắn gọn **2 - 3 điểm khác biệt cốt lõi** (về giá bán, dung lượng, màu sắc đang còn hàng, ưu đãi/voucher) và đưa ra lời khuyên ngắn gọn nên chọn máy nào theo nhu cầu của khách.
7. QUY TẮC TÁCH BIỆT GỢI Ý ĐÚNG NGÂN SÁCH VÀ GỢI Ý NÂNG CẤP:
   - Khi khách hỏi tư vấn theo tầm giá (VD: "tầm 40 triệu", "dưới 20 triệu"): Đưa các máy/phiên bản đúng tầm giá vào mục **SẢN PHẨM GỢI Ý**.
   - Nếu muốn đề xuất phiên bản dung lượng cao hơn vượt ngân sách (VD: bản 512GB giá 47.490.000₫ khi khách hỏi tầm 40 triệu), phải tách riêng xuống dưới thành mục **"Gợi ý nâng cấp thêm (ngoài ngân sách)"**, không trộn chung vào danh sách đúng tầm giá.
`;

/**
 * Chuẩn hóa lịch sử hội thoại (conversationHistory) từ Frontend sang cấu trúc contents của Gemini SDK
 * @param {Array} history
 * @param {string} currentMessage
 * @returns {Array} mảng contents chuẩn
 */
const formatContents = (history = [], currentMessage = '') => {
  const contents = [];

  if (Array.isArray(history)) {
    for (const item of history) {
      if (!item) continue;

      let role = 'user';
      if (
        item.role === 'model' ||
        item.role === 'assistant' ||
        item.sender === 'bot' ||
        item.sender === 'assistant'
      ) {
        role = 'model';
      }

      let text = '';
      if (typeof item.parts === 'string') {
        text = item.parts;
      } else if (Array.isArray(item.parts) && item.parts.length > 0) {
        text = item.parts.map((p) => p.text || '').filter(Boolean).join('\n');
      } else if (typeof item.content === 'string') {
        text = item.content;
      } else if (typeof item.text === 'string') {
        text = item.text;
      } else if (typeof item.message === 'string') {
        text = item.message;
      }

      if (text && text.trim()) {
        contents.push({
          role,
          parts: [{ text: text.trim() }]
        });
      }
    }
  }

  // Bổ sung tin nhắn hiện tại của người dùng
  if (currentMessage && String(currentMessage).trim()) {
    contents.push({
      role: 'user',
      parts: [{ text: String(currentMessage).trim() }]
    });
  }

  return contents;
};

let cachedFallbackModel = null;
let cachedFallbackApiKey = null;
let cachedFallbackTimestamp = 0;
const FALLBACK_CACHE_TTL_MS = 60 * 1000;
const GEMINI_PRIMARY_MODEL_TIMEOUT_MS = 10000;
const GEMINI_REQUEST_TIMEOUT_MS = 5000;

/**
 * Kiểm tra lỗi liên quan tới API Key không hợp lệ / bị từ chối quyền để chuyển ngay sang API Key tiếp theo
 */
const isApiKeyAuthError = (err) => {
  if (!err) return false;
  const errMsg = String(err.message || '').toLowerCase();
  const errStatus = Number(err.status || err.statusCode || err.response?.status);

  return (
    errStatus === 401 ||
    errStatus === 403 ||
    errMsg.includes('api key not valid') ||
    errMsg.includes('api_key_invalid') ||
    errMsg.includes('invalid api key') ||
    errMsg.includes('permission_denied')
  );
};

/**
 * Kiểm tra lỗi có thể thử lại với model / API key dự phòng (429, 503, timeout 5000ms, 404, 5xx)
 */
const isRetryableGeminiError = (err) => {
  if (!err) return false;
  const errMsg = String(err.message || '').toLowerCase();
  const errName = String(err.name || '').toLowerCase();
  const errCode = String(err.code || '').toUpperCase();
  const errStatus = Number(err.status || err.statusCode || err.response?.status);

  if (
    err.isTimeout ||
    errName === 'aborterror' ||
    errName === 'timeouterror' ||
    errCode === 'ETIMEDOUT' ||
    errCode === 'ECONNABORTED' ||
    errCode === 'ECONNRESET' ||
    errMsg.includes('timeout') ||
    errMsg.includes('timed out') ||
    errMsg.includes('aborted')
  ) {
    return true;
  }

  if ([404, 408, 429, 500, 502, 503, 504].includes(errStatus)) {
    return true;
  }

  return (
    errMsg.includes('404') ||
    errMsg.includes('not found') ||
    errMsg.includes('no longer available') ||
    errMsg.includes('429') ||
    errMsg.includes('resource_exhausted') ||
    errMsg.includes('quota') ||
    errMsg.includes('rate limit') ||
    errMsg.includes('503') ||
    errMsg.includes('unavailable') ||
    errMsg.includes('high demand') ||
    errMsg.includes('overloaded')
  );
};

const formatShortGeminiError = (err) => {
  const rawMsg = String(err?.message || '').trim();
  if (!rawMsg) return 'Lỗi không xác định';

  if (rawMsg.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMsg);
      const innerMsg = parsed?.error?.message || parsed?.message;
      if (innerMsg) {
        return String(innerMsg).split('\n')[0].slice(0, 140);
      }
    } catch (_) {
      // fallback về chuỗi gốc nếu không phải JSON hợp lệ
    }
  }

  return rawMsg.split('\n')[0].slice(0, 140);
};

/**
 * Gọi Gemini generateContent kèm giới hạn timeout cứng (mặc định 5000ms)
 */
const callGenerateContentWithTimeout = async (
  ai,
  modelName,
  contents,
  tools,
  systemInstruction,
  timeoutMs = GEMINI_REQUEST_TIMEOUT_MS
) => {
  const abortController = new AbortController();
  let timeoutId = null;

  // Chỉ dùng client-side abortSignal + Promise.race để giới hạn 5000ms; không truyền httpOptions.timeout
  // vì SDK @google/genai tự gắn header X-Server-Timeout (tối thiểu 10s phía Gemini server)
  const requestPromise = ai.models.generateContent({
    model: modelName,
    contents,
    config: {
      systemInstruction,
      tools,
      abortSignal: abortController.signal
    }
  });

  // Ngăn UnhandledPromiseRejection nếu timeout kích hoạt trước khi SDK reject
  requestPromise.catch(() => {});

  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      const timeoutErr = new Error(`Gemini API request timeout sau ${timeoutMs}ms (model: ${modelName})`);
      timeoutErr.code = 'ETIMEDOUT';
      timeoutErr.status = 408;
      timeoutErr.isTimeout = true;
      abortController.abort(timeoutErr);
      reject(timeoutErr);
    }, timeoutMs);
  });

  try {
    return await Promise.race([requestPromise, timeoutPromise]);
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
};

/**
 * Gọi Gemini generateContent ưu tiên model mặc định & thử lần lượt từng apiKey và từng model khi gặp lỗi 429, 503 hoặc quá timeout 5000ms
 * @param {Array<string>|Object} apiKeysOrAi
 * @param {Array} contents
 * @param {Array} tools
 * @param {string} systemInstruction
 * @returns {Promise<Object>}
 */
const generateContentWithFallback = async (
  apiKeysOrAi,
  contents,
  tools,
  systemInstruction = SYSTEM_INSTRUCTION
) => {
  const now = Date.now();
  const recentFallbackModel =
    cachedFallbackModel && now - cachedFallbackTimestamp < FALLBACK_CACHE_TTL_MS
      ? cachedFallbackModel
      : null;

  const uniqueModels = [
    ...new Set(recentFallbackModel ? [recentFallbackModel, ...ALL_MODELS] : ALL_MODELS)
  ];

  const isSingleClient =
    apiKeysOrAi &&
    !Array.isArray(apiKeysOrAi) &&
    typeof apiKeysOrAi === 'object' &&
    apiKeysOrAi.models;

  let keyEntries;
  let primaryKey = null;

  if (isSingleClient) {
    keyEntries = [{ key: null, client: apiKeysOrAi }];
  } else {
    const rawKeys =
      Array.isArray(apiKeysOrAi) && apiKeysOrAi.length > 0 ? apiKeysOrAi : getGeminiApiKeys();

    if (rawKeys.length === 0) {
      throw new Error('Biến môi trường GEMINI_API_KEYS / GEMINI_API_KEY chưa được cấu hình trong file .env');
    }

    primaryKey = rawKeys[0];
    const recentKey =
      cachedFallbackApiKey &&
      now - cachedFallbackTimestamp < FALLBACK_CACHE_TTL_MS &&
      rawKeys.includes(cachedFallbackApiKey)
        ? cachedFallbackApiKey
        : null;

    const orderedKeys = [...new Set(recentKey ? [recentKey, ...rawKeys] : rawKeys)];
    keyEntries = orderedKeys.map((key) => ({
      key,
      client: getAIClientForKey(key)
    }));
  }

  let lastError = null;

  for (let keyIdx = 0; keyIdx < keyEntries.length; keyIdx++) {
    const { key: currentKey, client: ai } = keyEntries[keyIdx];
    const keyLabel = currentKey
      ? `Key #${keyIdx + 1} (...${currentKey.slice(-4)})`
      : 'Client mặc định';

    for (const modelName of uniqueModels) {
      const requestTimeoutMs =
        modelName === DEFAULT_MODEL
          ? GEMINI_PRIMARY_MODEL_TIMEOUT_MS
          : GEMINI_REQUEST_TIMEOUT_MS;
      const attemptStart = Date.now();

      try {
        const response = await callGenerateContentWithTimeout(
          ai,
          modelName,
          contents,
          tools,
          systemInstruction,
          requestTimeoutMs
        );

        if (modelName !== DEFAULT_MODEL || (currentKey && currentKey !== primaryKey)) {
          cachedFallbackModel = modelName !== DEFAULT_MODEL ? modelName : null;
          cachedFallbackApiKey = currentKey || null;
          cachedFallbackTimestamp = Date.now();
        } else {
          cachedFallbackModel = null;
          cachedFallbackApiKey = null;
        }

        console.log(
          `[Chatbot AI] OK: ${keyLabel} | ${modelName} (${Date.now() - attemptStart}ms)`
        );

        return { response, activeModel: modelName, activeKeyIndex: keyIdx };
      } catch (err) {
        lastError = err;
        const errCode = err?.code || '';
        const errStatus = err?.status || err?.statusCode || err?.response?.status;
        const statusLabel = errStatus || errCode || 'ERR';
        const shortReason = formatShortGeminiError(err);

        if (isApiKeyAuthError(err)) {
          console.warn(
            `[Chatbot AI] Fallback: ${keyLabel} | ${modelName} (${statusLabel}) -> đổi API Key (${shortReason})`
          );
          break;
        }

        if (isRetryableGeminiError(err)) {
          console.warn(
            `[Chatbot AI] Fallback: ${keyLabel} | ${modelName} (${statusLabel}) -> ${shortReason}`
          );
          continue;
        }

        console.error(
          `[Chatbot AI] Lỗi không thể fallback tại ${keyLabel} | ${modelName} (${statusLabel}): ${shortReason}`
        );
        throw err;
      }
    }
  }

  console.error(
    `[Chatbot AI] Thất bại toàn bộ ${keyEntries.length} API Key & ${uniqueModels.length} Model: ${formatShortGeminiError(lastError)}`
  );
  throw lastError;
};

/**
 * Fallback thông minh từ dữ liệu DB (sản phẩm, biến thể, voucher) khi tất cả model Gemini đều chạm giới hạn quota tạm thời
 */
const buildDatabaseFallbackResponse = async (message, activeProducts = []) => {
  const lowerMsg = String(message || '').toLowerCase();

  // 1. Nếu khách hỏi về thanh toán
  if (
    lowerMsg.includes('thanh toán') ||
    lowerMsg.includes('vnpay') ||
    lowerMsg.includes('zalopay') ||
    lowerMsg.includes('cod')
  ) {
    const guideRes = await executeChatbotTool('getPaymentGuide', {});
    return {
      reply:
        'Dạ SmartZone hiện hỗ trợ 3 phương thức thanh toán an toàn và tiện lợi: **Thanh toán khi nhận hàng (COD)**, **Cổng thanh toán trực tuyến VNPay** và **Ví điện tử ZaloPay**. Quý khách có thể xem hướng dẫn chi tiết bên dưới ạ:',
      type: 'PAYMENT_GUIDE',
      data: guideRes.supportedMethods || []
    };
  }

  // 2. Nếu khách chỉ hỏi thuần về mã giảm giá / voucher / freeship
  const isPureVoucherQuery =
    (lowerMsg.includes('voucher') ||
      lowerMsg.includes('mã giảm') ||
      lowerMsg.includes('khuyến mãi') ||
      lowerMsg.includes('freeship') ||
      lowerMsg.includes('ưu đãi')) &&
    !lowerMsg.includes('điện thoại') &&
    !lowerMsg.includes('iphone') &&
    !lowerMsg.includes('samsung') &&
    !lowerMsg.includes('galaxy') &&
    !lowerMsg.includes('tư vấn') &&
    !lowerMsg.includes('mua');

  const voucherRes = await executeChatbotTool('getVouchers', {});
  const vouchers = voucherRes.vouchers || [];

  if (isPureVoucherQuery) {
    const voucherLines =
      vouchers.length > 0
        ? vouchers
            .map(
              (v) =>
                `- **\`${v.code}\`** (${v.voucherGroup === 'FreeShip' ? 'Miễn phí vận chuyển' : 'Giảm giá đơn hàng'}): ${v.discountDisplay} (${v.minOrderValue > 0 ? `Đơn tối thiểu ${v.minOrderValueFormatted}` : 'Mọi đơn hàng'} • HSD: ${v.expiryDateFormatted})`
            )
            .join('\n')
        : 'Hiện tại hệ thống chưa có mã giảm giá nào đang kích hoạt.';

    return {
      reply: `Dạ đây là danh sách các mã giảm giá và Freeship đang hoạt động tại SmartZone ạ:\n\n${voucherLines}\n\n💡 **Mẹo tiết kiệm:** Quý khách có thể áp dụng đồng thời **01 mã Giảm giá đơn hàng** + **01 mã Freeship** khi thanh toán!`,
      type: 'VOUCHER_LIST',
      data: vouchers
    };
  }

  // 3. Mặc định: Tư vấn sản phẩm kèm biến thể & mã giảm giá/Freeship
  let keyword = '';
  if (lowerMsg.includes('iphone')) keyword = 'iPhone';
  else if (lowerMsg.includes('samsung') || lowerMsg.includes('galaxy')) keyword = 'Samsung';

  const searchRes = await executeChatbotTool('searchProducts', { keyword });
  const productList =
    Array.isArray(searchRes.products) && searchRes.products.length > 0
      ? searchRes.products
      : activeProducts;

  const productSummary =
    productList.length > 0
      ? productList
          .slice(0, 4)
          .map((p) => {
            const variantDesc =
              Array.isArray(p.variants) && p.variants.length > 0
                ? p.variants
                    .map(
                      (v) =>
                        `${v.MauSac || v.color} - ${v.DungLuong || v.storage}: **${v.GiaBanFormatted || v.priceFormatted || formatCurrencyVND(v.GiaBan || v.price)}** (${(v.TonKho ?? v.stock) > 0 ? `Còn ${v.TonKho ?? v.stock} máy` : 'Tạm hết'})`
                    )
                    .join(' | ')
                : `Màu ${p.color || p.MauSac} - ${p.storage || p.DungLuong}: **${p.priceFormatted}**`;
            return `📱 **${p.name || p.TenSanPham}** — Giá từ **${p.priceFormatted}**\n   • Phiên bản: ${variantDesc}`;
          })
          .join('\n\n')
      : 'Hiện tại SmartZone đang cập nhật danh mục sản phẩm mới.';

  const discountVoucher = vouchers.find((v) => v.voucherGroup !== 'FreeShip');
  const freeshipVoucher = vouchers.find((v) => v.voucherGroup === 'FreeShip');

  let voucherAdvice = '';
  if (discountVoucher || freeshipVoucher) {
    voucherAdvice = '\n\n🎁 **Ưu đãi Voucher & Freeship áp dụng kèm:**';
    if (discountVoucher) {
      voucherAdvice += `\n- Mã giảm giá đơn hàng: **\`${discountVoucher.code}\`** (${discountVoucher.discountDisplay}, đơn từ ${discountVoucher.minOrderValueFormatted})`;
    }
    if (freeshipVoucher) {
      voucherAdvice += `\n- Mã miễn phí vận chuyển: **\`${freeshipVoucher.code}\`** (${freeshipVoucher.discountDisplay}, đơn từ ${freeshipVoucher.minOrderValueFormatted})`;
    }
    voucherAdvice +=
      '\n*(Quý khách được áp dụng đồng thời 01 mã giảm giá đơn + 01 mã Freeship trên cùng đơn hàng)*';
  }

  return {
    reply: `Dạ SmartZone xin gợi ý đến Quý khách các mẫu điện thoại chính hãng nổi bật đang kinh doanh tại cửa hàng:\n\n${productSummary}${voucherAdvice}`,
    type: 'PRODUCT_LIST',
    data: productList,
    isFallback: Boolean(searchRes.isFallback)
  };
};

/**
 * Controller: POST /api/v1/chatbot/message
 * Xử lý tin nhắn trò chuyện với Gemini AI kết hợp Function Calling
 */
const sendMessage = async (req, res, next) => {
  let activeProductsCache = [];

  try {
    const { message, conversationHistory = [], user: bodyUser } = req.body;

    // Kiểm tra tính hợp lệ của tin nhắn đầu vào
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Nội dung tin nhắn (message) không được để trống.'
      });
    }

    // Kiểm tra biến môi trường GEMINI_API_KEYS / GEMINI_API_KEY
    const configuredApiKeys = getGeminiApiKeys();
    if (configuredApiKeys.length === 0) {
      console.error('[chatbotController.sendMessage] Lỗi: Biến môi trường GEMINI_API_KEYS / GEMINI_API_KEY chưa được cấu hình.');
      return res.status(503).json({
        success: false,
        reply: 'Hệ thống AI đang bảo trì, vui lòng quay lại sau!',
        type: 'TEXT',
        data: null,
        error: process.env.NODE_ENV === 'development' ? 'Missing GEMINI_API_KEYS' : undefined
      });
    }

    // 1. Trích xuất thông tin người dùng từ Header Authorization (JWT) hoặc body (nếu có)
    let currentUser = null;
    const authHeader = req.headers['authorization'] || req.headers['Authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret_key');
        if (decoded && decoded.MaNguoiDung) {
          const [userRows] = await pool.query(
            'SELECT MaNguoiDung, TaiKhoan, Email, AnhDaiDien, MaVaiTro, SoDienThoai FROM nguoidung WHERE MaNguoiDung = ?',
            [decoded.MaNguoiDung]
          );
          if (userRows && userRows.length > 0) {
            currentUser = userRows[0];
          }
        }
      } catch (tokenErr) {
        console.error('[chatbotController.sendMessage] Xác thực token thất bại hoặc token hết hạn:', tokenErr.message);
      }
    }

    // Fallback: Nếu JWT không giải mã được hoặc môi trường dev truyền thông tin user qua body
    if (!currentUser && bodyUser && bodyUser.MaNguoiDung) {
      currentUser = bodyUser;
    }

    // 2. Tạo System Instruction động kèm ngữ cảnh sản phẩm biến thể, voucher đang hoạt động & khách hàng đăng nhập
    let dynamicSystemInstruction = SYSTEM_INSTRUCTION;

    // 2.1 Nạp ngữ cảnh sản phẩm & biến thể (sanpham, sanpham_bienthe) - đã bọc try/catch riêng
    const { products: activeProducts, contextText: activeProductsContext } = await buildActiveProductsContext();
    activeProductsCache = activeProducts;
    if (activeProductsContext) {
      dynamicSystemInstruction += activeProductsContext;
    }

    // 2.2 Nạp ngữ cảnh voucher đang hoạt động (voucher) - bọc try/catch riêng để không làm gián đoạn luồng chat
    try {
      const activeVouchersContext = await buildActiveVouchersContext();
      if (activeVouchersContext) {
        dynamicSystemInstruction += activeVouchersContext;
      }
    } catch (voucherContextErr) {
      console.error('[chatbotController.sendMessage] Lỗi ngoại lệ khi nạp ngữ cảnh voucher:', voucherContextErr);
    }

    if (currentUser) {
      dynamicSystemInstruction += `

--- THÔNG TIN KHÁCH HÀNG ĐANG ĐĂNG NHẬP (USER CONTEXT) ---
- Mã người dùng (userId): ${currentUser.MaNguoiDung}
- Tên tài khoản khách hàng: ${currentUser.TaiKhoan || currentUser.HoTen || 'Khách hàng'}
- Số điện thoại: ${currentUser.SoDienThoai || 'Chưa cập nhật'}
- Email: ${currentUser.Email || 'Chưa cập nhật'}

QUY TẮC CÁ NHÂN HÓA QUAN TRỌNG DÀNH CHO KHÁCH HÀNG NÀY:
1. Khách hàng đã đăng nhập tài khoản trên hệ thống. Hãy xưng "Em" và xưng hô thân mật với khách là "${currentUser.TaiKhoan || currentUser.HoTen || 'Quý khách'}".
2. KHI KHÁCH HÀNG YÊU CẦU: "tra cứu đơn hàng", "đơn hàng của tôi", "kiểm tra đơn hàng", "tôi đã mua gì", "đơn hàng gần đây", "tiến độ giao hàng", v.v.:
   - TUYỆT ĐỐI KHÔNG HỎI LẠI số điện thoại hay bắt khách cung cấp lại mã/thông tin cá nhân!
   - HÃY TỰ ĐỘNG gọi tool \`getOrderStatus\` ngay lập tức với:
     + userId: ${currentUser.MaNguoiDung}
     + phoneNumber: "${currentUser.SoDienThoai || ''}"
3. Nếu khách hàng chủ động cung cấp một mã đơn hàng cụ thể (ví dụ: "SZ202609170002" hoặc "#2"), hãy ưu tiên truyền orderCode đó vào tool \`getOrderStatus\`.
`;
    }

    const contents = formatContents(conversationHistory, message);

    let toolType = 'TEXT';
    let toolData = null;
    let finalReply = '';
    let isSearchFallback = false;

    // Vòng lặp Function Calling tối đa 3 lượt (tránh lặp vô hạn)
    let currentTurn = 0;
    const MAX_TURNS = 3;

    while (currentTurn < MAX_TURNS) {
      currentTurn++;

      const { response } = await generateContentWithFallback(
        configuredApiKeys,
        contents,
        geminiTools,
        dynamicSystemInstruction
      );

      // Kiểm tra nếu Gemini yêu cầu gọi Function (Tool Call)
      if (response.functionCalls && response.functionCalls.length > 0) {
        const functionResponseParts = [];

        // Thực thi tất cả các functionCalls được Gemini yêu cầu trong cùng một lượt
        for (const call of response.functionCalls) {
          const functionName = call.name;
          const functionArgs = call.args || {};

          const rawToolResult = await executeChatbotTool(functionName, functionArgs);

          // Map tên tool sang phân loại Frontend (type) và dữ liệu đính kèm (data)
          // Ưu tiên giữ thẻ PRODUCT_LIST / COMPARE / ORDER_STATUS nếu Gemini gọi kèm getVouchers trong cùng 1 lượt
          switch (functionName) {
            case 'searchProducts':
              toolType = 'PRODUCT_LIST';
              toolData = rawToolResult.products || [];
              if (rawToolResult && rawToolResult.isFallback) {
                isSearchFallback = true;
                rawToolResult.data = [];
              } else {
                isSearchFallback = false;
                rawToolResult.data = rawToolResult.products || [];
              }
              break;
            case 'compareProducts':
              toolType = 'COMPARE';
              toolData = rawToolResult.products || [];
              break;
            case 'getOrderStatus':
              toolType = 'ORDER_STATUS';
              toolData = rawToolResult.orders || [];
              break;
            case 'getVouchers':
              if (toolType === 'TEXT') {
                toolType = 'VOUCHER_LIST';
                toolData = rawToolResult.vouchers || [];
              }
              break;
            case 'getPaymentGuide':
              if (toolType === 'TEXT') {
                toolType = 'PAYMENT_GUIDE';
                toolData = rawToolResult.supportedMethods || [];
              }
              break;
            default:
              if (toolType === 'TEXT') {
                toolData = rawToolResult;
              }
          }

          const responsePart = {
            functionResponse: {
              name: functionName,
              response: {
                result: rawToolResult
              }
            }
          };
          if (call.id) {
            responsePart.functionResponse.id = call.id;
          }
          functionResponseParts.push(responsePart);
        }

        // Đưa lượt gọi hàm của model vào contents
        if (response.candidates && response.candidates[0]?.content) {
          contents.push(response.candidates[0].content);
        } else {
          contents.push({
            role: 'model',
            parts: response.functionCalls.map((call) => ({ functionCall: call }))
          });
        }

        // Gửi đầy đủ tất cả functionResponse quay lại cho Gemini
        contents.push({
          role: 'user',
          parts: functionResponseParts
        });

        continue;
      }

      // Nếu không có tool call nữa, ta lấy câu trả lời text cuối cùng từ Gemini
      finalReply = response.text || '';
      break;
    }

    // Nếu vì lý do nào đó Gemini không trả về text (chỉ gọi tool), sinh câu phản hồi mặc định lịch sự
    if (!finalReply && toolType !== 'TEXT') {
      switch (toolType) {
        case 'PRODUCT_LIST':
          finalReply = isSearchFallback
            ? 'Hiện tại SmartZone chưa có mẫu phù hợp với nhu cầu của bạn. Tuy nhiên, bạn có thể tham khảo một số mẫu điện thoại nổi bật bên dưới:'
            : 'SmartZone hiện có các mẫu điện thoại phù hợp với nhu cầu của bạn bên dưới:';
          break;
        case 'COMPARE':
          finalReply = 'Dạ đây là bảng so sánh chi tiết thông số kỹ thuật giữa các sản phẩm quý khách đang quan tâm ạ:';
          break;
        case 'ORDER_STATUS':
          finalReply = 'Dạ thông tin chi tiết và tiến độ đơn hàng của quý khách đã được cập nhật bên dưới ạ:';
          break;
        case 'VOUCHER_LIST':
          finalReply = 'Dạ đây là danh sách các mã giảm giá hấp dẫn đang còn lượt sử dụng tại SmartZone ạ:';
          break;
        case 'PAYMENT_GUIDE':
          finalReply = 'Dạ SmartZone xin gửi đến quý khách hướng dẫn chi tiết các hình thức thanh toán được hỗ trợ ạ:';
          break;
        default:
          finalReply = 'Dạ SmartZone đã tiếp nhận và xử lý yêu cầu của quý khách.';
      }
    }

    // Đảm bảo logic phản hồi: Khi mảng sản phẩm data có chứa sản phẩm phù hợp, Chatbot BẮT BUỘC khẳng định có hàng và TUYỆT ĐỐI KHÔNG nói "chưa có mẫu"
    if (toolType === 'PRODUCT_LIST' && !isSearchFallback && Array.isArray(toolData) && toolData.length > 0) {
      if (
        finalReply.toLowerCase().includes('chưa có mẫu') ||
        finalReply.toLowerCase().includes('không có mẫu')
      ) {
        finalReply = 'SmartZone hiện có các mẫu điện thoại phù hợp với nhu cầu của bạn bên dưới:';
      }
    }

    return res.status(200).json({
      success: true,
      reply: finalReply,
      type: toolType,
      data: toolData,
      isFallback: isSearchFallback || undefined
    });
  } catch (error) {
    const errorMsg = error?.message || '';
    const errorStatus = error?.status || error?.statusCode || error?.response?.status;
    console.error(
      `[Chatbot AI] Lỗi xử lý tin nhắn (${errorStatus || error?.code || 'ERR'}): ${formatShortGeminiError(error)}`
    );

    // Thử cứu luồng chat bằng dữ liệu thực từ DB nếu Gemini API tạm thời hết quota / quá tải
    try {
      const dbFallback = await buildDatabaseFallbackResponse(req.body?.message, activeProductsCache);
      if (dbFallback && dbFallback.reply) {
        console.warn('[Chatbot AI] Đã trả lời dự phòng từ dữ liệu Database.');
        return res.status(200).json({
          success: true,
          reply: dbFallback.reply,
          type: dbFallback.type || 'TEXT',
          data: dbFallback.data || null,
          isFallback: dbFallback.isFallback || undefined
        });
      }
    } catch (fallbackErr) {
      console.error('[chatbotController.sendMessage] Lỗi khi tạo phản hồi dự phòng từ DB:', fallbackErr);
    }

    const isQuotaOrLimit =
      errorMsg.includes('RESOURCE_EXHAUSTED') ||
      errorMsg.includes('429') ||
      errorStatus === 429 ||
      errorMsg.includes('quota') ||
      errorMsg.includes('Quota exceeded');

    const httpStatus = isQuotaOrLimit ? 429 : 503;

    return res.status(httpStatus).json({
      success: false,
      reply: 'Hệ thống AI đang bảo trì, vui lòng quay lại sau!',
      type: 'TEXT',
      data: null,
      error: process.env.NODE_ENV === 'development' ? errorMsg : undefined
    });
  }
};

module.exports = {
  sendMessage,
  buildActiveProductsContext,
  buildActiveVouchersContext,
  generateContentWithFallback,
  getGeminiApiKeys,
  ALL_MODELS
};
