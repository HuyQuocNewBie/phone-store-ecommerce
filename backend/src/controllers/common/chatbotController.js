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

  return [...new Set(singleKey ? [singleKey, ...keysFromList] : keysFromList)];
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
 * Chuẩn hóa chuỗi tiếng Việt về dạng không dấu, chữ thường để so khớp linh hoạt
 */
const normalizeVietnameseText = (text = '') =>
  String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Chuyển đổi giá trị số kèm đơn vị tiền tệ Việt Nam (triệu / tr / củ / m / VND) sang số nguyên VNĐ
 */
const parseVietnameseMoneyToken = (majorStr, unitStr = '', minorStr = '') => {
  const unit = normalizeVietnameseText(unitStr);
  const rawMajor = String(majorStr || '').trim();
  const rawMinor = String(minorStr || '').trim();

  if (!rawMajor) return null;

  // Dạng triệu/tr/củ/m (VD: "40 triệu", "35tr", "27,5tr", "27tr5", "27 triệu 5")
  if (['trieu', 'tr', 'cu', 'm'].includes(unit)) {
    const normalizedMajor = Number(rawMajor.replace(',', '.'));
    if (isNaN(normalizedMajor) || normalizedMajor <= 0) return null;

    let totalMillion = normalizedMajor;
    if (rawMinor && !rawMajor.includes('.') && !rawMajor.includes(',')) {
      const minorNum = Number(rawMinor);
      if (!isNaN(minorNum)) {
        totalMillion += minorNum / Math.pow(10, rawMinor.length);
      }
    }

    const vnd = Math.round(totalMillion * 1_000_000);
    return vnd >= 500_000 && vnd <= 500_000_000 ? vnd : null;
  }

  // Dạng số tiền VNĐ đầy đủ (VD: "40.000.000", "35000000đ")
  const digitsOnly = rawMajor.replace(/[.,\s]/g, '');
  const numericVal = Number(digitsOnly);
  if (isNaN(numericVal)) return null;
  return numericVal >= 500_000 && numericVal <= 500_000_000 ? numericVal : null;
};

/**
 * Trích xuất ngân sách từ câu hỏi người dùng (VD: "40 triệu", "35tr", "dưới 30tr", "từ 25 đến 42 triệu")
 */
const extractBudgetFromMessage = (message = '') => {
  const raw = String(message || '').trim();
  if (!raw) return null;

  const lower = raw.toLowerCase();

  // 1. Khoảng giá theo triệu: "từ 25 đến 35 triệu", "25 - 40tr", "25tr đến 42tr"
  const millionRangeRegex =
    /(?:từ|tu)?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:triệu|trieu|tr|củ|cu|m)?\s*(?:-|–|~|đến|den|tới|toi)\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(triệu|trieu|tr|củ|cu|m)(?:\s*(\d{1,2}))?(?=\s|$|[.,!?;)/])/i;
  const millionRangeMatch = lower.match(millionRangeRegex);
  if (millionRangeMatch) {
    const firstVal = parseVietnameseMoneyToken(millionRangeMatch[1], millionRangeMatch[3]);
    const secondVal = parseVietnameseMoneyToken(
      millionRangeMatch[2],
      millionRangeMatch[3],
      millionRangeMatch[4]
    );
    if (firstVal && secondVal) {
      const minBudget = Math.min(firstVal, secondVal);
      const maxBudget = Math.max(firstVal, secondVal);
      return {
        mode: 'range',
        minBudget,
        maxBudget,
        targetBudget: Math.round((minBudget + maxBudget) / 2),
        label: `từ ${formatCurrencyVND(minBudget)} đến ${formatCurrencyVND(maxBudget)}`
      };
    }
  }

  // 2. Khoảng giá theo VNĐ đầy đủ: "25.000.000 - 40.000.000"
  const vndRangeRegex =
    /(\d{1,3}(?:[.,]\d{3}){2}|\d{7,9})\s*(?:đ|đồng|dong|vnd|vnđ)?\s*(?:-|–|~|đến|den|tới|toi)\s*(\d{1,3}(?:[.,]\d{3}){2}|\d{7,9})\s*(?:đ|đồng|dong|vnd|vnđ)?/i;
  const vndRangeMatch = lower.match(vndRangeRegex);
  if (vndRangeMatch) {
    const firstVal = parseVietnameseMoneyToken(vndRangeMatch[1]);
    const secondVal = parseVietnameseMoneyToken(vndRangeMatch[2]);
    if (firstVal && secondVal) {
      const minBudget = Math.min(firstVal, secondVal);
      const maxBudget = Math.max(firstVal, secondVal);
      return {
        mode: 'range',
        minBudget,
        maxBudget,
        targetBudget: Math.round((minBudget + maxBudget) / 2),
        label: `từ ${formatCurrencyVND(minBudget)} đến ${formatCurrencyVND(maxBudget)}`
      };
    }
  }

  // 3. Một mốc ngân sách đơn: "40 triệu", "35tr", "27tr5", "27.5 triệu", "40.000.000đ"
  let amount = null;
  let matchIndex = -1;
  let matchLength = 0;

  const singleMillionRegex =
    /(\d{1,3}(?:[.,]\d{1,2})?)\s*(triệu|trieu|tr|củ|cu|m)(?:\s*(rưỡi|ruoi|\d{1,2}))?(?=\s|$|[.,!?;)/])/i;
  const singleMillionMatch = lower.match(singleMillionRegex);
  if (singleMillionMatch) {
    const minorToken =
      singleMillionMatch[3] &&
      ['rưỡi', 'ruoi'].includes(singleMillionMatch[3].toLowerCase())
        ? '5'
        : singleMillionMatch[3] || '';
    amount = parseVietnameseMoneyToken(singleMillionMatch[1], singleMillionMatch[2], minorToken);
    matchIndex = singleMillionMatch.index;
    matchLength = singleMillionMatch[0].length;
  } else {
    const singleVndRegex =
      /(\d{1,3}(?:[.,]\d{3}){2}|\d{7,9})\s*(?:đ|đồng|dong|vnd|vnđ)?(?=\s|$|[.,!?;)/])/i;
    const singleVndMatch = lower.match(singleVndRegex);
    if (singleVndMatch) {
      const candidate = singleVndMatch[1];
      // Tránh nhận nhầm số điện thoại (bắt đầu bằng 0 và đủ 10 số) thành giá tiền
      if (!/^0\d{8,10}$/.test(candidate.replace(/[.,]/g, ''))) {
        amount = parseVietnameseMoneyToken(candidate);
        matchIndex = singleVndMatch.index;
        matchLength = singleVndMatch[0].length;
      }
    }
  }

  if (!amount) return null;

  const prefixContext = normalizeVietnameseText(lower.slice(Math.max(0, matchIndex - 24), matchIndex));
  const suffixContext = normalizeVietnameseText(
    lower.slice(matchIndex + matchLength, matchIndex + matchLength + 24)
  );

  const isUnder =
    /(?:duoi|khong qua|toi da|nho hon|thap hon|<=|<)\s*$/.test(prefixContext) ||
    /^(?:tro xuong|do lai|quay dau)/.test(suffixContext);
  const isOver =
    /(?:tren|hon|toi thieu|>=|>)\s*$/.test(prefixContext) ||
    /^(?:tro len)/.test(suffixContext);

  if (isUnder) {
    return {
      mode: 'under',
      minBudget: 0,
      maxBudget: amount,
      targetBudget: amount,
      label: `dưới ${formatCurrencyVND(amount)}`
    };
  }

  if (isOver) {
    return {
      mode: 'over',
      minBudget: amount,
      maxBudget: null,
      targetBudget: amount,
      label: `trên ${formatCurrencyVND(amount)}`
    };
  }

  return {
    mode: 'around',
    minBudget: Math.round(amount * 0.85),
    maxBudget: Math.round(amount * 1.12),
    targetBudget: amount,
    label: `tầm ${formatCurrencyVND(amount)}`
  };
};

/**
 * Truy vấn danh sách sản phẩm và các biến thể đang còn hàng (TonKho > 0) trực tiếp từ MySQL
 */
const fetchInStockProductsForFallback = async (db = pool) => {
  const [rows] = await db.query(
    `SELECT
       sp.MaSanPham,
       sp.TenSanPham,
       sp.NhomSanPham,
       sp.Anh,
       sp.Gia,
       sp.TonKho AS TonKhoSanPham,
       sp.DungLuong AS DungLuongSanPham,
       sp.MauSac AS MauSacSanPham,
       sp.TrangThai AS TrangThaiSanPham,
       sp.MoTa,
       l.TenLoaiSanPham AS DanhMuc,
       nsx.TenNhaSanXuat AS ThuongHieu,
       bt.MaBienThe,
       bt.MaSKU,
       bt.MauSac AS MauSacBienThe,
       bt.DungLuong AS DungLuongBienThe,
       bt.AnhBienThe,
       bt.GiaBan,
       bt.TonKho AS TonKhoBienThe,
       bt.TrangThai AS TrangThaiBienThe
     FROM sanpham sp
     LEFT JOIN sanpham_bienthe bt
       ON sp.MaSanPham = bt.MaSanPham
       AND bt.TrangThai = 'DangBan'
       AND bt.TonKho > 0
     LEFT JOIN loaisanpham l ON sp.MaLoaiSanPham = l.MaLoaiSanPham
     LEFT JOIN nhasanxuat nsx ON sp.MaNhaSanXuat = nsx.MaNhaSanXuat
     WHERE sp.TrangThai = 'DangBan'
       AND (
         bt.MaBienThe IS NOT NULL
         OR (
           sp.TonKho > 0
           AND NOT EXISTS (
             SELECT 1
             FROM sanpham_bienthe bt_all
             WHERE bt_all.MaSanPham = sp.MaSanPham
           )
         )
       )
     ORDER BY sp.MaSanPham DESC, bt.GiaBan ASC, bt.MaBienThe ASC`
  );

  const productMap = new Map();

  for (const row of rows || []) {
    const pid = Number(row.MaSanPham);
    if (!productMap.has(pid)) {
      const basePrice = Number(row.Gia) || 0;
      productMap.set(pid, {
        MaSanPham: pid,
        productId: pid,
        TenSanPham: row.TenSanPham,
        name: row.TenSanPham,
        NhomSanPham: row.NhomSanPham || null,
        productGroup: row.NhomSanPham || null,
        Anh: row.Anh || null,
        imageUrl: row.Anh || null,
        Gia: basePrice,
        price: basePrice,
        priceFormatted: formatCurrencyVND(basePrice),
        TonKho: Number(row.TonKhoSanPham) || 0,
        stock: Number(row.TonKhoSanPham) || 0,
        DungLuong: row.DungLuongSanPham || 'Tiêu chuẩn',
        storage: row.DungLuongSanPham || 'Tiêu chuẩn',
        MauSac: row.MauSacSanPham || 'Tiêu chuẩn',
        color: row.MauSacSanPham || 'Tiêu chuẩn',
        TrangThai: row.TrangThaiSanPham || 'DangBan',
        status: row.TrangThaiSanPham || 'DangBan',
        MoTa: row.MoTa || '',
        description: row.MoTa
          ? row.MoTa.slice(0, 150) + (row.MoTa.length > 150 ? '...' : '')
          : '',
        DanhMuc: row.DanhMuc || 'Điện thoại',
        category: row.DanhMuc || 'Điện thoại',
        ThuongHieu: row.ThuongHieu || 'Chưa cập nhật',
        brand: row.ThuongHieu || 'Chưa cập nhật',
        variants: []
      });
    }

    if (row.MaBienThe) {
      const prod = productMap.get(pid);
      const variantPrice = Number(row.GiaBan) || Number(row.Gia) || 0;
      const variantStock = Number(row.TonKhoBienThe) || 0;
      prod.variants.push({
        variantId: Number(row.MaBienThe),
        MaBienThe: Number(row.MaBienThe),
        MaSanPham: pid,
        sku: row.MaSKU || null,
        MaSKU: row.MaSKU || null,
        color: row.MauSacBienThe || row.MauSacSanPham || 'Tiêu chuẩn',
        MauSac: row.MauSacBienThe || row.MauSacSanPham || 'Tiêu chuẩn',
        storage: row.DungLuongBienThe || row.DungLuongSanPham || 'Tiêu chuẩn',
        DungLuong: row.DungLuongBienThe || row.DungLuongSanPham || 'Tiêu chuẩn',
        imageUrl: row.AnhBienThe || row.Anh || null,
        AnhBienThe: row.AnhBienThe || row.Anh || null,
        price: variantPrice,
        GiaBan: variantPrice,
        priceFormatted: formatCurrencyVND(variantPrice),
        GiaBanFormatted: formatCurrencyVND(variantPrice),
        stock: variantStock,
        TonKho: variantStock,
        status: row.TrangThaiBienThe || 'DangBan',
        TrangThai: row.TrangThaiBienThe || 'DangBan'
      });
    }
  }

  // Chuẩn hóa giá thấp nhất và tổng tồn kho theo các biến thể còn hàng
  const products = Array.from(productMap.values()).map((p) => {
    if (p.variants.length > 0) {
      const prices = p.variants.map((v) => v.GiaBan).filter((pr) => pr > 0);
      const minPrice = prices.length > 0 ? Math.min(...prices) : p.Gia;
      const maxPrice = prices.length > 0 ? Math.max(...prices) : p.Gia;
      const totalStock = p.variants.reduce((sum, v) => sum + (v.TonKho || 0), 0);
      return {
        ...p,
        Gia: minPrice,
        price: minPrice,
        priceFormatted: formatCurrencyVND(minPrice),
        minPrice,
        maxPrice,
        TonKho: totalStock,
        stock: totalStock
      };
    }
    return {
      ...p,
      minPrice: p.Gia,
      maxPrice: p.Gia
    };
  });

  return products;
};

/**
 * Truy vấn danh sách voucher đang hoạt động trực tiếp từ bảng `voucher`
 */
const fetchActiveVouchersForFallback = async (db = pool) => {
  const [rows] = await db.query(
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

  return (rows || []).map((v) => {
    const voucherGroup =
      v.NhomVoucher === 'FreeShip' || v.LoaiGiam === 'freeship' ? 'FreeShip' : 'GiamGiaDon';
    const maxDiscount =
      v.GiamToiDa !== null && v.GiamToiDa !== undefined && Number(v.GiamToiDa) > 0
        ? Number(v.GiamToiDa)
        : null;
    const maxCapText = maxDiscount ? ` (tối đa ${formatCurrencyVND(maxDiscount)})` : '';
    const discountVal = Number(v.GiaTriGiam) || 0;
    const minOrderVal = Number(v.GiaTriToiThieu) || 0;

    let discountDisplay = '';
    if (voucherGroup === 'FreeShip') {
      if (v.LoaiGiam === 'phantram') {
        discountDisplay = `Giảm ${discountVal}% phí vận chuyển${maxCapText}`;
      } else if (v.LoaiGiam === 'freeship') {
        discountDisplay =
          discountVal > 0
            ? `Miễn phí vận chuyển lên đến ${formatCurrencyVND(discountVal)}`
            : `Miễn phí vận chuyển${maxCapText}`;
      } else {
        discountDisplay = `Giảm ${formatCurrencyVND(discountVal)} phí vận chuyển${maxCapText}`;
      }
    } else if (v.LoaiGiam === 'phantram') {
      discountDisplay = `Giảm ${discountVal}% giá trị đơn hàng${maxCapText}`;
    } else {
      discountDisplay = `Giảm trực tiếp ${formatCurrencyVND(discountVal)}${maxCapText}`;
    }

    const expiryDate = new Date(v.NgayHetHan);
    const expiryDateFormatted = isNaN(expiryDate.getTime())
      ? String(v.NgayHetHan)
      : expiryDate.toLocaleDateString('vi-VN');

    const minOrderCondition =
      minOrderVal > 0
        ? `đơn tối thiểu ${formatCurrencyVND(minOrderVal)}`
        : 'áp dụng cho mọi đơn hàng';

    return {
      voucherId: Number(v.MaVoucher),
      MaVoucher: Number(v.MaVoucher),
      code: v.Code,
      Code: v.Code,
      voucherGroup,
      NhomVoucher: voucherGroup,
      discountType: v.LoaiGiam,
      LoaiGiam: v.LoaiGiam,
      discountValue: discountVal,
      GiaTriGiam: discountVal,
      maxDiscount,
      GiamToiDa: maxDiscount,
      discountDisplay,
      minOrderValue: minOrderVal,
      GiaTriToiThieu: minOrderVal,
      minOrderValueFormatted: formatCurrencyVND(minOrderVal),
      minOrderCondition,
      remainingQuantity: Number(v.SoLuong) || 0,
      SoLuong: Number(v.SoLuong) || 0,
      expiryDate: v.NgayHetHan,
      expiryDateFormatted,
      description: `[${voucherGroup === 'FreeShip' ? 'Freeship' : 'Giảm giá đơn'}] Mã ${v.Code}: ${discountDisplay} (${minOrderCondition}). Còn ${v.SoLuong} lượt, HSD: ${expiryDateFormatted}.`
    };
  });
};

/**
 * Tính số tiền được giảm dự kiến khi áp dụng một voucher lên đơn hàng có giá trị `orderPrice`
 */
const estimateVoucherSavings = (voucher, orderPrice = 0) => {
  if (!voucher || orderPrice <= 0) return 0;
  if (orderPrice < (voucher.minOrderValue || 0)) return 0;

  if (voucher.discountType === 'phantram') {
    const rawDiscount = Math.round((orderPrice * voucher.discountValue) / 100);
    return voucher.maxDiscount ? Math.min(rawDiscount, voucher.maxDiscount) : rawDiscount;
  }

  return voucher.discountValue || 0;
};

/**
 * Định dạng một sản phẩm kèm danh sách phiên bản & màu sắc đang còn hàng (TonKho > 0)
 */
const formatInStockProductLine = (product, highlightVoucher = null) => {
  const brandLabel =
    product.ThuongHieu && product.ThuongHieu !== 'Chưa cập nhật' ? ` (${product.ThuongHieu})` : '';

  if (!Array.isArray(product.variants) || product.variants.length === 0) {
    return `📱 **${product.TenSanPham}**${brandLabel} — Giá: **${product.priceFormatted}**\n- Phiên bản: ${product.DungLuong} • Màu **${product.MauSac}** (Còn ${product.TonKho} máy)`;
  }

  // Gom các biến thể còn hàng theo dung lượng + giá bán để hiển thị gọn và tự nhiên
  const groupMap = new Map();
  for (const v of product.variants) {
    if ((v.TonKho || 0) <= 0) continue;
    const key = `${v.DungLuong}__${v.GiaBan}`;
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        storage: v.DungLuong,
        price: v.GiaBan,
        priceFormatted: v.GiaBanFormatted || formatCurrencyVND(v.GiaBan),
        colors: []
      });
    }
    groupMap.get(key).colors.push(`**${v.MauSac}** (còn ${v.TonKho} máy)`);
  }

  const variantBullets = Array.from(groupMap.values()).map(
    (g) => `- Bản **${g.storage}** — Giá **${g.priceFormatted}** | Màu có sẵn: ${g.colors.join(', ')}`
  );

  let discountNote = '';
  if (highlightVoucher) {
    const saving = estimateVoucherSavings(highlightVoucher, product.minPrice || product.Gia);
    if (saving > 0) {
      const afterPrice = Math.max(0, (product.minPrice || product.Gia) - saving);
      discountNote = `\n- 💡 Áp mã \`${highlightVoucher.code}\` (giảm ${formatCurrencyVND(saving)}) chỉ còn khoảng **${formatCurrencyVND(afterPrice)}**!`;
    }
  }

  return `📱 **${product.TenSanPham}**${brandLabel}\n${variantBullets.join('\n')}${discountNote}`;
};

/**
 * Định dạng mục ưu đãi Voucher & Freeship đang hoạt động từ bảng `voucher`
 */
const buildVoucherAdviceSection = (vouchers = [], referencePrice = 0, showAll = true) => {
  if (!Array.isArray(vouchers) || vouchers.length === 0) {
    return '';
  }

  const discountVouchers = vouchers.filter((v) => v.voucherGroup !== 'FreeShip');
  const freeshipVouchers = vouchers.filter((v) => v.voucherGroup === 'FreeShip');

  const pickList = (list) => {
    if (showAll) return list;
    if (referencePrice > 0) {
      const eligible = list.filter((v) => referencePrice >= (v.minOrderValue || 0));
      if (eligible.length > 0) return eligible;
    }
    return list.slice(0, 2);
  };

  const chosenDiscount = pickList(discountVouchers);
  const chosenFreeship = pickList(freeshipVouchers);

  const lines = [];
  for (const v of chosenDiscount) {
    lines.push(
      `- Mã **\`${v.code}\`** (Giảm giá đơn): **${v.discountDisplay}** — Điều kiện: ${v.minOrderCondition} *(còn ${v.remainingQuantity} lượt, HSD: ${v.expiryDateFormatted})*`
    );
  }
  for (const v of chosenFreeship) {
    lines.push(
      `- Mã **\`${v.code}\`** (Freeship): **${v.discountDisplay}** — Điều kiện: ${v.minOrderCondition} *(còn ${v.remainingQuantity} lượt, HSD: ${v.expiryDateFormatted})*`
    );
  }

  if (lines.length === 0) return '';

  return `\n\n🎁 **Ưu đãi Voucher & Freeship đang áp dụng tại SmartZone:**\n${lines.join('\n')}\n\n💡 *Mẹo tiết kiệm: Anh/Chị có thể áp dụng đồng thời **01 mã Giảm giá đơn hàng** + **01 mã Freeship** trên cùng một đơn hàng ạ!*`;
};

/**
 * Hàm dự phòng thông minh từ cơ sở dữ liệu MySQL khi toàn bộ API Key & Model Gemini đều thất bại.
 * Truy vấn trực tiếp bảng `sanpham`, `sanpham_bienthe` (TonKho > 0) và `voucher` (đang hoạt động)
 * để luôn tư vấn đúng máy, đúng giá, đúng màu còn hàng và đúng mã giảm giá.
 *
 * @param {string} userMessage - Tin nhắn khách hàng gửi lên
 * @param {Object} db - MySQL connection pool (mặc định `pool`)
 * @param {Object} [options] - Ngữ cảnh bổ sung (VD: `{ currentUser }`)
 * @returns {Promise<{ reply: string, type: string, data: any, isFallback?: boolean }>}
 */
const buildLocalSmartFallback = async (userMessage, db = pool, options = {}) => {
  const rawMessage = String(userMessage || '').trim();
  const lowerMsg = rawMessage.toLowerCase();
  const normalizedMsg = normalizeVietnameseText(rawMessage);
  const currentUser = options?.currentUser || null;

  // 1. Nhận diện yêu cầu hướng dẫn thanh toán
  if (
    normalizedMsg.includes('thanh toan') ||
    normalizedMsg.includes('vnpay') ||
    normalizedMsg.includes('zalopay') ||
    /\bcod\b/.test(normalizedMsg) ||
    normalizedMsg.includes('chuyen khoan')
  ) {
    const guideRes = await executeChatbotTool('getPaymentGuide', {});
    return {
      reply:
        'Dạ SmartZone hiện hỗ trợ 3 phương thức thanh toán nhanh chóng và an toàn: **Thanh toán khi nhận hàng (COD)**, **Cổng thanh toán VNPay** và **Ví điện tử ZaloPay**. Anh/Chị xem hướng dẫn chi tiết từng bước ở bên dưới nhé ạ!',
      type: 'PAYMENT_GUIDE',
      data: guideRes.supportedMethods || []
    };
  }

  // 2. Nhận diện yêu cầu tra cứu đơn hàng
  const orderCodeMatch = rawMessage.match(/\b(SZ\d{8}\d+)\b/i) || rawMessage.match(/(?:mã\s*đơn|đơn\s*hàng|đơn)\s*#?(\d+)\b/i);
  const phoneMatch = rawMessage.match(/\b(0\d{9})\b/);
  const asksAboutOrder =
    Boolean(orderCodeMatch) ||
    normalizedMsg.includes('tra cuu don') ||
    normalizedMsg.includes('kiem tra don') ||
    normalizedMsg.includes('don hang cua toi') ||
    normalizedMsg.includes('trang thai don') ||
    normalizedMsg.includes('tien do giao') ||
    normalizedMsg.includes('toi da mua gi');

  if (asksAboutOrder) {
    const orderCode = orderCodeMatch ? orderCodeMatch[1] : '';
    const phoneNumber = phoneMatch ? phoneMatch[1] : currentUser?.SoDienThoai || '';
    const userId = currentUser?.MaNguoiDung || undefined;

    if (orderCode || phoneNumber || userId) {
      const orderRes = await executeChatbotTool('getOrderStatus', {
        orderCode,
        phoneNumber,
        userId
      });
      if (orderRes.success && Array.isArray(orderRes.orders) && orderRes.orders.length > 0) {
        return {
          reply: `Dạ em đã tra cứu được **${orderRes.orders.length} đơn hàng** gần nhất của Anh/Chị trên hệ thống SmartZone. Anh/Chị xem chi tiết tiến độ giao hàng ở thẻ bên dưới nhé ạ!`,
          type: 'ORDER_STATUS',
          data: orderRes.orders
        };
      }
      return {
        reply:
          'Dạ em chưa tìm thấy đơn hàng nào khớp với thông tin vừa cung cấp ạ. Anh/Chị vui lòng kiểm tra lại **mã đơn hàng** (VD: `SZ202609170002`) hoặc **số điện thoại đặt hàng** để em tra cứu lại ngay giúp mình nhé!',
        type: 'TEXT',
        data: null
      };
    }

    return {
      reply:
        'Dạ để kiểm tra tiến độ đơn hàng nhanh nhất, Anh/Chị vui lòng nhắn giúp em **mã đơn hàng** (VD: `SZ202609170002`) hoặc **số điện thoại đặt hàng** để em tra cứu ngay trên hệ thống SmartZone nhé ạ!',
      type: 'TEXT',
      data: null
    };
  }

  // 3. Truy vấn dữ liệu thật từ MySQL: sản phẩm còn hàng (`sanpham` + `sanpham_bienthe`) & mã giảm giá (`voucher`)
  const [inStockProducts, activeVouchers] = await Promise.all([
    fetchInStockProductsForFallback(db),
    fetchActiveVouchersForFallback(db)
  ]);

  // 4. Kiểm tra câu hỏi ngoài phạm vi công nghệ / SmartZone (Domain Guardrail)
  const techOrStoreSignals = [
    'dien thoai',
    'smartphone',
    'may',
    'iphone',
    'apple',
    'samsung',
    'galaxy',
    'xiaomi',
    'redmi',
    'oppo',
    'vivo',
    'realme',
    'pixel',
    'honor',
    'nokia',
    'sony',
    'asus',
    'pro max',
    'ultra',
    'gb',
    'tb',
    'pin',
    'camera',
    'man hinh',
    'chip',
    'mau',
    'gia',
    'mua',
    'tu van',
    'so sanh',
    'voucher',
    'ma giam',
    'giam gia',
    'khuyen mai',
    'uu dai',
    'freeship',
    'free ship',
    'mien phi van chuyen',
    'ship',
    'smartzone',
    'cua hang',
    'shop',
    'ton kho',
    'con hang',
    'bao hanh',
    'trieu',
    'tr',
    'cu'
  ];
  const offTopicSignals = [
    'thoi tiet',
    'quan an',
    'bo ne',
    'an gi',
    'nau an',
    'mon an',
    'giai toan',
    'viet tho',
    'lam tho',
    'bong da',
    'chinh tri',
    'benh vien',
    'thuoc',
    'du lich',
    'xo so',
    'tu vi'
  ];
  const hasTechSignal = techOrStoreSignals.some((kw) => normalizedMsg.includes(kw));
  const hasOffTopicSignal = offTopicSignals.some((kw) => normalizedMsg.includes(kw));

  if (hasOffTopicSignal && !hasTechSignal) {
    return {
      reply:
        'Dạ em là Trợ lý AI của SmartZone nên chỉ hỗ trợ các thông tin công nghệ, điện thoại, đơn hàng và ưu đãi tại cửa hàng thôi ạ! Anh/Chị có cần em tư vấn chọn máy hay gửi mã giảm giá hôm nay không ạ?',
      type: 'TEXT',
      data: null
    };
  }

  // 5. Nhận diện lời chào đơn giản
  const isGreeting =
    /^(xin chao|chao|hello|hi|hey|alo|shop oi|ad oi|ban oi|smartzone oi)\b/.test(normalizedMsg) &&
    normalizedMsg.split(' ').length <= 6 &&
    !extractBudgetFromMessage(rawMessage) &&
    !/\b(iphone|samsung|galaxy|xiaomi|oppo|vivo|voucher|ma giam|freeship|gia|mua|tu van|so sanh|don hang)\b/.test(
      normalizedMsg
    );

  if (isGreeting) {
    const featuredNames = inStockProducts
      .slice(0, 3)
      .map((p) => `**${p.TenSanPham}** (${p.priceFormatted})`)
      .join(', ');
    const voucherBrief =
      activeVouchers.length > 0
        ? ` cùng **${activeVouchers.length} mã ưu đãi / Freeship** đang hoạt động`
        : '';

    return {
      reply: `Dạ em chào Anh/Chị! 👋 Em là nhân viên tư vấn của **SmartZone**. Hiện cửa hàng đang sẵn hàng các dòng máy chính hãng nổi bật như ${featuredNames || 'điện thoại chính hãng mới nhất'}${voucherBrief}.\n\nAnh/Chị đang quan tâm tầm giá bao nhiêu (VD: *tầm 30 triệu*, *40 triệu*) hoặc dòng máy nào để em tư vấn chi tiết nhất ạ?`,
      type: inStockProducts.length > 0 ? 'PRODUCT_LIST' : 'TEXT',
      data: inStockProducts.length > 0 ? inStockProducts.slice(0, 4) : null
    };
  }

  // 6. Trích xuất ngân sách, thương hiệu, dung lượng, màu sắc & từ khóa sản phẩm từ câu hỏi
  const budget = extractBudgetFromMessage(rawMessage);

  const asksVoucher =
    normalizedMsg.includes('voucher') ||
    normalizedMsg.includes('ma giam') ||
    normalizedMsg.includes('giam gia') ||
    normalizedMsg.includes('khuyen mai') ||
    normalizedMsg.includes('freeship') ||
    normalizedMsg.includes('free ship') ||
    normalizedMsg.includes('mien phi van chuyen') ||
    normalizedMsg.includes('uu dai') ||
    normalizedMsg.includes('ma ship');

  const brandAliases = [
    { canonical: 'apple', aliases: ['iphone', 'apple', 'ios', 'pro max'] },
    { canonical: 'samsung', aliases: ['samsung', 'galaxy', 's25', 's24', 's23', 'z fold', 'z flip', 'ultra'] },
    { canonical: 'xiaomi', aliases: ['xiaomi', 'redmi', 'poco'] },
    { canonical: 'oppo', aliases: ['oppo', 'reno', 'find x'] },
    { canonical: 'vivo', aliases: ['vivo', 'iqoo'] },
    { canonical: 'realme', aliases: ['realme'] },
    { canonical: 'honor', aliases: ['honor'] },
    { canonical: 'google', aliases: ['pixel'] },
    { canonical: 'oneplus', aliases: ['oneplus'] },
    { canonical: 'sony', aliases: ['sony', 'xperia'] },
    { canonical: 'asus', aliases: ['asus', 'rog phone'] },
    { canonical: 'nokia', aliases: ['nokia'] }
  ];

  const detectedBrands = [];
  for (const entry of brandAliases) {
    if (entry.aliases.some((alias) => normalizedMsg.includes(alias))) {
      detectedBrands.push(entry.canonical);
    }
  }
  if (/\bip\s*\d{1,2}\b/.test(normalizedMsg) && !detectedBrands.includes('apple')) {
    detectedBrands.push('apple');
  }

  const storageMatches = [...normalizedMsg.matchAll(/\b(64|128|256|512)\s*gb\b|\b(1|2)\s*tb\b/g)].map((m) =>
    m[0].replace(/\s+/g, '').toLowerCase()
  );

  // Nhận diện câu hỏi thuần về Voucher / Freeship (không hỏi tư vấn máy cụ thể và không có ngân sách)
  const asksAboutProduct =
    Boolean(budget) ||
    detectedBrands.length > 0 ||
    storageMatches.length > 0 ||
    normalizedMsg.includes('dien thoai') ||
    normalizedMsg.includes('tu van') ||
    normalizedMsg.includes('mua may') ||
    normalizedMsg.includes('mua dien thoai') ||
    normalizedMsg.includes('nen mua') ||
    normalizedMsg.includes('gia may') ||
    normalizedMsg.includes('con hang') ||
    normalizedMsg.includes('mau sac') ||
    normalizedMsg.includes('so sanh');

  if (asksVoucher && !asksAboutProduct) {
    if (activeVouchers.length === 0) {
      return {
        reply:
          'Dạ hiện tại SmartZone chưa có mã khuyến mãi nào đang mở trong khung giờ này ạ. Anh/Chị theo dõi cửa hàng để cập nhật các đợt Flash Sale & Voucher mới nhất nhé!',
        type: 'VOUCHER_LIST',
        data: []
      };
    }

    const discountVouchers = activeVouchers.filter((v) => v.voucherGroup !== 'FreeShip');
    const freeshipVouchers = activeVouchers.filter((v) => v.voucherGroup === 'FreeShip');

    const sections = [];
    if (discountVouchers.length > 0) {
      sections.push(
        `🏷️ **Nhóm Giảm giá đơn hàng:**\n${discountVouchers
          .map(
            (v) =>
              `- **\`${v.code}\`**: **${v.discountDisplay}** • Điều kiện: ${v.minOrderCondition} *(còn ${v.remainingQuantity} lượt • HSD: ${v.expiryDateFormatted})*`
          )
          .join('\n')}`
      );
    }
    if (freeshipVouchers.length > 0) {
      sections.push(
        `🚚 **Nhóm Miễn phí vận chuyển (Freeship):**\n${freeshipVouchers
          .map(
            (v) =>
              `- **\`${v.code}\`**: **${v.discountDisplay}** • Điều kiện: ${v.minOrderCondition} *(còn ${v.remainingQuantity} lượt • HSD: ${v.expiryDateFormatted})*`
          )
          .join('\n')}`
      );
    }

    return {
      reply: `Dạ em gửi Anh/Chị danh sách các mã giảm giá và Freeship đang hoạt động tại **SmartZone** hôm nay ạ:\n\n${sections.join('\n\n')}\n\n💡 **Mẹo săn deal:** Anh/Chị được áp dụng đồng thời **01 mã Giảm giá đơn hàng** + **01 mã Freeship** trên cùng một đơn hàng khi thanh toán. Anh/Chị bấm sao chép mã ở thẻ bên dưới để dùng ngay nhé ạ!`,
      type: 'VOUCHER_LIST',
      data: activeVouchers
    };
  }

  // 7. Chấm điểm & lọc sản phẩm theo tên máy / hãng / dung lượng / màu sắc
  const stopWords = new Set([
    'tu',
    'van',
    'cho',
    'minh',
    'em',
    'anh',
    'chi',
    'toi',
    'muon',
    'mua',
    'dien',
    'thoai',
    'may',
    'tam',
    'khoang',
    'duoi',
    'tren',
    'gia',
    'bao',
    'nhieu',
    'trieu',
    'tr',
    'cu',
    'co',
    'khong',
    'nao',
    'tot',
    'nhat',
    'hien',
    'tai',
    'con',
    'hang',
    'mau',
    'gi',
    'ma',
    'giam',
    'voucher',
    'freeship',
    'uu',
    'dai',
    'khuyen',
    'mai',
    'voi',
    'va',
    'hay',
    'nen',
    'chon',
    'so',
    'sanh',
    'vs',
    'smartzone',
    'shop',
    'ban',
    'loai',
    'dong',
    'ngan',
    'sach',
    'dong',
    'vnd'
  ]);

  const queryTokens = normalizedMsg
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !stopWords.has(tok) && !/^\d{1,2}(tr|m)?$/.test(tok));

  // Kiểm tra người dùng có nhắc tới tên hãng/dòng máy cụ thể không
  const hasKeywordFilter = detectedBrands.length > 0 || storageMatches.length > 0;

  const scoreProductByQuery = (product) => {
    const searchableText = normalizeVietnameseText(
      [
        product.TenSanPham,
        product.ThuongHieu,
        product.DanhMuc,
        product.NhomSanPham,
        ...product.variants.map((v) => `${v.DungLuong} ${v.MauSac}`)
      ].join(' ')
    );

    let score = 0;

    if (detectedBrands.length > 0) {
      const brandMatched = detectedBrands.some((brand) => {
        if (brand === 'apple') {
          return searchableText.includes('apple') || searchableText.includes('iphone');
        }
        if (brand === 'samsung') {
          return searchableText.includes('samsung') || searchableText.includes('galaxy');
        }
        return searchableText.includes(brand);
      });
      if (!brandMatched) return -1;
      score += 5;
    }

    if (storageMatches.length > 0) {
      const storageMatched = storageMatches.some((st) =>
        searchableText.replace(/\s+/g, '').includes(st)
      );
      if (storageMatched) {
        score += 4;
      } else {
        score -= 2;
      }
    }

    for (const token of queryTokens) {
      if (searchableText.includes(token)) {
        score += 2;
      }
    }

    return score;
  };

  // Kiểm tra yêu cầu so sánh sản phẩm
  const asksCompare =
    normalizedMsg.includes('so sanh') ||
    /\bvs\b/.test(normalizedMsg) ||
    normalizedMsg.includes('khac nhau') ||
    normalizedMsg.includes('khac gi');

  if (asksCompare && inStockProducts.length >= 2) {
    const scoredForCompare = inStockProducts
      .map((p) => ({ product: p, score: scoreProductByQuery(p) }))
      .sort((a, b) => b.score - a.score);

    const positiveMatches = scoredForCompare.filter((item) => item.score > 0).map((i) => i.product);
    const compareCandidates =
      positiveMatches.length >= 2 ? positiveMatches.slice(0, 3) : inStockProducts.slice(0, 2);

    const compareIds = compareCandidates.map((p) => p.MaSanPham);
    const compareRes = await executeChatbotTool('compareProducts', { productIds: compareIds });
    const compareProductsList =
      compareRes.success && Array.isArray(compareRes.products) && compareRes.products.length >= 2
        ? compareRes.products
        : compareCandidates;

    const bestDiscountVoucher = activeVouchers.find((v) => v.voucherGroup !== 'FreeShip') || null;
    const summaryLines = compareCandidates.map((p) => formatInStockProductLine(p, bestDiscountVoucher));
    const voucherSection = buildVoucherAdviceSection(
      activeVouchers,
      Math.max(...compareCandidates.map((p) => p.minPrice || p.Gia)),
      true
    );

    return {
      reply: `Dạ em gửi Anh/Chị tóm tắt nhanh các mẫu máy đang so sánh (kèm **Bảng so sánh thông số trực quan** ngay bên dưới ạ):\n\n${summaryLines.join('\n\n')}${voucherSection}\n\nAnh/Chị ưu tiên hệ điều hành iOS hay Android, hoặc cần tối ưu ngân sách ở mức nào để em chốt giúp mình phiên bản hợp lý nhất ạ?`,
      type: 'COMPARE',
      data: compareProductsList
    };
  }

  // Lọc theo từ khóa / thương hiệu / dung lượng
  let keywordMatchedProducts = inStockProducts;
  let keywordMismatchNote = '';

  if (hasKeywordFilter) {
    const scored = inStockProducts
      .map((p) => ({ product: p, score: scoreProductByQuery(p) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      let filteredByKeywords = scored.map((item) => item.product);
      // Nếu khách nêu rõ dung lượng (VD: "512GB") và có sản phẩm khớp đúng dung lượng đó -> chỉ ưu tiên giữ đúng bản đó
      if (storageMatches.length > 0) {
        const exactStorageMatches = filteredByKeywords.filter((p) => {
          const storageText = normalizeVietnameseText(
            [p.TenSanPham, p.DungLuong, ...p.variants.map((v) => v.DungLuong)].join(' ')
          ).replace(/\s+/g, '');
          return storageMatches.some((st) => storageText.includes(st));
        });
        if (exactStorageMatches.length > 0) {
          filteredByKeywords = exactStorageMatches;
        }
      }
      keywordMatchedProducts = filteredByKeywords;
    } else {
      keywordMatchedProducts = [];
      const brandLabel = detectedBrands.length > 0 ? detectedBrands.join('/').toUpperCase() : '';
      const storageLabel = storageMatches.length > 0 ? storageMatches.join('/').toUpperCase() : '';
      const requestedDesc = [brandLabel, storageLabel].filter(Boolean).join(' ');
      keywordMismatchNote = requestedDesc
        ? `hiện tại SmartZone tạm hết hoặc chưa có sẵn mẫu **${requestedDesc}** đúng yêu cầu`
        : 'hiện tại SmartZone chưa có sẵn đúng dòng máy Anh/Chị vừa hỏi';
    }
  } else if (queryTokens.length > 0) {
    const softScored = inStockProducts
      .map((p) => ({ product: p, score: scoreProductByQuery(p) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);
    if (softScored.length > 0) {
      keywordMatchedProducts = softScored.map((item) => item.product);
    }
  }

  // 8. Lọc theo ngân sách (nếu người dùng có nêu số tiền như "40 triệu", "35tr", "dưới 30tr"...)
  let matchedProducts = keywordMatchedProducts;
  let upgradeProducts = [];
  let isSearchFallback = false;
  let introLine = '';

  if (budget && keywordMatchedProducts.length > 0) {
    const matchesBudget = (product) => {
      const price = product.minPrice || product.Gia;
      if (budget.mode === 'under') {
        return price <= budget.maxBudget;
      }
      if (budget.mode === 'over') {
        return price >= budget.minBudget;
      }
      if (budget.mode === 'range') {
        return price >= budget.minBudget && price <= budget.maxBudget;
      }
      // mode === 'around': chỉ lọc các máy nằm sát tầm ngân sách (-15% đến +12%), không gộp các máy thấp hơn quá xa như kiểu "dưới X triệu"
      return price >= budget.minBudget && price <= budget.maxBudget;
    };

    const inBudget = keywordMatchedProducts.filter(matchesBudget);
    const aboveBudget = keywordMatchedProducts.filter((p) => {
      const price = p.minPrice || p.Gia;
      if (budget.mode === 'under') {
        return price > budget.maxBudget && price <= budget.maxBudget * 1.35;
      }
      if (budget.mode === 'around') {
        return price > budget.maxBudget && price <= budget.targetBudget * 1.35;
      }
      return false;
    });

    if (inBudget.length > 0) {
      if (budget.mode === 'around') {
        inBudget.sort(
          (a, b) =>
            Math.abs((a.minPrice || a.Gia) - budget.targetBudget) -
            Math.abs((b.minPrice || b.Gia) - budget.targetBudget)
        );
      } else if (budget.mode === 'under') {
        inBudget.sort((a, b) => (b.minPrice || b.Gia) - (a.minPrice || a.Gia));
      } else {
        inBudget.sort((a, b) => (a.minPrice || a.Gia) - (b.minPrice || b.Gia));
      }

      matchedProducts = inBudget;
      upgradeProducts = aboveBudget.sort((a, b) => (a.minPrice || a.Gia) - (b.minPrice || b.Gia));
      introLine = `Dạ với ngân sách **${budget.label}**, SmartZone hiện đang sẵn hàng các mẫu điện thoại chính hãng cực kỳ phù hợp sau đây ạ:`;
    } else {
      isSearchFallback = true;
      matchedProducts = [...keywordMatchedProducts].sort(
        (a, b) =>
          Math.abs((a.minPrice || a.Gia) - (budget.targetBudget || budget.maxBudget || 0)) -
          Math.abs((b.minPrice || b.Gia) - (budget.targetBudget || budget.maxBudget || 0))
      );
      introLine = `Dạ hiện tại SmartZone chưa có mẫu máy nào nằm đúng mức **${budget.label}**, tuy nhiên em xin gợi ý các mẫu đang sẵn hàng gần tầm giá nhất để Anh/Chị tham khảo kèm ưu đãi giảm giá ạ:`;
    }
  } else if (keywordMatchedProducts.length === 0) {
    isSearchFallback = true;
    matchedProducts = inStockProducts;
    introLine = `Dạ ${keywordMismatchNote || 'hiện tại SmartZone chưa tìm thấy mẫu đúng tiêu chí vừa nêu'}, tuy nhiên Anh/Chị có thể tham khảo các dòng điện thoại chính hãng đang có sẵn hàng tại cửa hàng bên dưới ạ:`;
  } else {
    introLine =
      'Dạ SmartZone xin gửi Anh/Chị các mẫu điện thoại chính hãng đang sẵn hàng (kèm giá bán và màu sắc thực tế trong kho) ạ:';
  }

  // 9. Kiểm tra nếu khách hỏi màu cụ thể nhưng màu đó đang hết hàng (TonKho = 0)
  const colorCheckList = [
    { label: 'Đen', keys: ['mau den', ' den'] },
    { label: 'Bạc', keys: ['mau bac', ' bac'] },
    { label: 'Trắng', keys: ['mau trang', ' trang'] },
    { label: 'Đỏ Burgundy', keys: ['burgundy', 'mau do'] },
    { label: 'Băng Thanh', keys: ['bang thanh'] }
  ];
  let outOfStockColorNotice = '';
  for (const c of colorCheckList) {
    if (c.keys.some((k) => ` ${normalizedMsg}`.includes(k))) {
      const hasColorInMatched = matchedProducts.some((p) =>
        p.variants.some(
          (v) => v.TonKho > 0 && normalizeVietnameseText(v.MauSac).includes(normalizeVietnameseText(c.label))
        )
      );
      if (!hasColorInMatched && matchedProducts.length > 0) {
        outOfStockColorNotice = `\n\nℹ️ *Lưu ý về màu sắc:* Hiện phiên bản màu **${c.label}** tạm hết hàng trong kho, các màu đang còn sẵn giao ngay em đã liệt kê chi tiết ở trên ạ!`;
      }
      break;
    }
  }

  // 10. Tìm mã giảm giá tốt nhất áp dụng cho mức giá sản phẩm gợi ý
  const topMatched = matchedProducts.slice(0, 4);
  const topPrice = topMatched.length > 0 ? Math.max(...topMatched.map((p) => p.minPrice || p.Gia)) : 0;

  const eligibleDiscounts = activeVouchers
    .filter((v) => v.voucherGroup !== 'FreeShip' && topPrice >= (v.minOrderValue || 0))
    .sort((a, b) => estimateVoucherSavings(b, topPrice) - estimateVoucherSavings(a, topPrice));
  const bestDiscountVoucher = eligibleDiscounts[0] || null;

  const productBlocks =
    topMatched.length > 0
      ? topMatched.map((p) => formatInStockProductLine(p, bestDiscountVoucher)).join('\n\n')
      : 'Hiện tại SmartZone đang cập nhật thêm sản phẩm mới vào kho, Anh/Chị vui lòng để lại nhu cầu để nhân viên hỗ trợ nhanh nhất ạ.';

  let upgradeSection = '';
  if (upgradeProducts.length > 0) {
    const upgradeBlocks = upgradeProducts
      .slice(0, 2)
      .map((p) => formatInStockProductLine(p, bestDiscountVoucher))
      .join('\n\n');
    upgradeSection = `\n\n✨ **Gợi ý nâng cấp thêm (ngoài ngân sách):**\n${upgradeBlocks}`;
  }

  const voucherSection = buildVoucherAdviceSection(activeVouchers, topPrice, true);

  const closingLine =
    '\n\nAnh/Chị ưng mẫu máy hoặc màu sắc nào cứ nhắn em để em tư vấn chi tiết hơn hoặc hỗ trợ đặt hàng áp mã ưu đãi ngay nhé ạ! 😊';

  return {
    reply: `${introLine}\n\n${productBlocks}${upgradeSection}${outOfStockColorNotice}${voucherSection}${closingLine}`,
    type: topMatched.length > 0 ? 'PRODUCT_LIST' : 'TEXT',
    data: topMatched.length > 0 ? topMatched : null,
    isFallback: isSearchFallback || undefined
  };
};

/**
 * Controller: POST /api/v1/chatbot/message
 * Xử lý tin nhắn trò chuyện với Gemini AI kết hợp Function Calling
 */
const sendMessage = async (req, res, next) => {
  let activeProductsCache = [];
  let currentUser = null;

  try {
    const { message, conversationHistory = [], user: bodyUser } = req.body;

    // Kiểm tra tính hợp lệ của tin nhắn đầu vào
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Nội dung tin nhắn (message) không được để trống.'
      });
    }

    // 1. Trích xuất thông tin người dùng từ Header Authorization (JWT) hoặc body (nếu có)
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

    // Kiểm tra biến môi trường GEMINI_API_KEYS / GEMINI_API_KEY
    // Nếu chưa cấu hình API key, chuyển sang khối catch để kích hoạt buildLocalSmartFallback từ DB
    const configuredApiKeys = getGeminiApiKeys();
    if (configuredApiKeys.length === 0) {
      throw new Error('Missing GEMINI_API_KEYS: Chuyển sang chế độ tư vấn dự phòng từ cơ sở dữ liệu MySQL');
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
    const errorStatus = error?.status || error?.statusCode || error?.response?.status;
    console.error(
      `[Chatbot AI] Toàn bộ API Key / Model Gemini thất bại (${errorStatus || error?.code || 'ERR'}): ${formatShortGeminiError(error)}`
    );

    const userMessage = req.body?.message || '';
    const db = pool;

    // Kích hoạt hàm dự phòng thông minh từ cơ sở dữ liệu MySQL khi toàn bộ API Key & Model Gemini đều thất bại
    try {
      const localFallback = await buildLocalSmartFallback(userMessage, db, { currentUser });
      if (localFallback && localFallback.reply) {
        console.warn('[Chatbot AI] Đã kích hoạt buildLocalSmartFallback từ cơ sở dữ liệu MySQL.');
        return res.status(200).json({
          success: true,
          reply: localFallback.reply,
          type: localFallback.type || 'TEXT',
          data: localFallback.data ?? null,
          isFallback: localFallback.isFallback || undefined
        });
      }
    } catch (fallbackErr) {
      console.error('[chatbotController.sendMessage] Lỗi khi chạy buildLocalSmartFallback:', fallbackErr);
    }

    // Lớp bảo vệ tuyệt đối cuối cùng (kể cả khi DB gián đoạn tức thời): KHÔNG BAO GIỜ trả về thông báo bảo trì
    const cachedProducts = Array.isArray(activeProductsCache)
      ? activeProductsCache.filter((p) => (p.TonKho || p.stock || 0) > 0).slice(0, 3)
      : [];

    if (cachedProducts.length > 0) {
      const cachedSummary = cachedProducts
        .map((p) => `📱 **${p.TenSanPham || p.name}** — Giá từ **${p.priceFormatted || formatCurrencyVND(p.Gia || p.price)}**`)
        .join('\n');

      return res.status(200).json({
        success: true,
        reply: `Dạ SmartZone xin gửi nhanh đến Anh/Chị các mẫu điện thoại chính hãng nổi bật đang có tại cửa hàng:\n\n${cachedSummary}\n\nAnh/Chị muốn em tư vấn chi tiết hơn về mẫu máy, tầm giá hay mã giảm giá nào cứ nhắn em nhé ạ! 😊`,
        type: 'PRODUCT_LIST',
        data: cachedProducts
      });
    }

    return res.status(200).json({
      success: true,
      reply:
        'Dạ em chào Anh/Chị! Em là nhân viên tư vấn của **SmartZone**. Anh/Chị đang quan tâm dòng điện thoại nào (VD: iPhone, Samsung), ngân sách dự kiến khoảng bao nhiêu hay cần xem các mã giảm giá / Freeship đang áp dụng để em hỗ trợ ngay cho mình ạ? 😊',
      type: 'TEXT',
      data: null
    });
  }
};

module.exports = {
  sendMessage,
  buildActiveProductsContext,
  buildActiveVouchersContext,
  buildLocalSmartFallback,
  generateContentWithFallback,
  getGeminiApiKeys,
  ALL_MODELS
};
