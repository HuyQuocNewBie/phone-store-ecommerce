const multer = require('multer');
const { pool } = require('../../../config/db');
const { cloudinary } = require('../../../utils/cloudinary');

const ALLOWED_BANNER_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_BANNER_SIZE = 5 * 1024 * 1024;

/**
 * Multer memory storage cho ảnh banner (jpeg/png/webp/gif, tối đa 5MB)
 */
const bannerMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BANNER_SIZE },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_BANNER_MIMES.includes(file.mimetype)) {
      return cb(
        Object.assign(new Error('Định dạng ảnh không hợp lệ. Chỉ chấp nhận JPEG, PNG, WEBP hoặc GIF.'), {
          code: 'INVALID_MIME_TYPE'
        }),
        false
      );
    }
    cb(null, true);
  }
});

/**
 * Helper upload buffer ảnh banner lên Cloudinary (folder: banners)
 */
const uploadBannerBufferToCloudinary = (buffer) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'banners',
        resource_type: 'image'
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    stream.end(buffer);
  });
};

/**
 * Middleware upload 1 ảnh banner qua Multer -> Cloudinary
 * Hỗ trợ tên field phổ biến: HinhAnh, image, Anh, file
 * Gán req.file.path = secure_url nếu upload thành công
 */
const uploadBannerImage = (req, res, next) => {
  const uploadFields = bannerMulter.fields([
    { name: 'HinhAnh', maxCount: 1 },
    { name: 'image', maxCount: 1 },
    { name: 'Anh', maxCount: 1 },
    { name: 'file', maxCount: 1 }
  ]);

  uploadFields(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_UNEXPECTED_FILE') {
          return res.status(400).json({
            success: false,
            message: `Lỗi upload: Tên trường file không hợp lệ ('${err.field || 'không xác định'}'). Vui lòng sử dụng key 'HinhAnh'.`
          });
        }
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            success: false,
            message: 'Lỗi upload: Kích thước ảnh banner vượt quá giới hạn cho phép (5MB).'
          });
        }
        return res.status(400).json({
          success: false,
          message: `Lỗi upload file (Multer): ${err.message}`
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || 'Lỗi tải file ảnh banner'
      });
    }

    const uploadedFile =
      req.files?.HinhAnh?.[0] ||
      req.files?.image?.[0] ||
      req.files?.Anh?.[0] ||
      req.files?.file?.[0] ||
      null;

    if (!uploadedFile) {
      return next();
    }

    try {
      const result = await uploadBannerBufferToCloudinary(uploadedFile.buffer);
      uploadedFile.path = result.secure_url;
      uploadedFile.cloudinaryId = result.public_id;
      req.file = uploadedFile;
      return next();
    } catch (uploadError) {
      return res.status(500).json({
        success: false,
        message: `Lỗi upload ảnh banner lên Cloudinary: ${uploadError.message}`
      });
    }
  });
};

const BANNER_COLUMNS =
  'MaBanner, TieuDe, MoTaNgan, HinhAnh, LienKetDich, LoaiBanner, ThuTuHienThi, TrangThai, NgayTao';

/**
 * Helper chuẩn hóa giá trị LoaiBanner ('Chinh' hoặc 'Phu')
 */
const normalizeBannerType = (value, defaultValue = 'Chinh') => {
  if (value === undefined || value === null || String(value).trim() === '') {
    return defaultValue;
  }
  const normalized = String(value).trim().toLowerCase();
  if (normalized === 'chinh') return 'Chinh';
  if (normalized === 'phu') return 'Phu';
  return null;
};

/**
 * Helper validate dữ liệu text của banner
 */
const pickField = (body, ...keys) => {
  for (const k of keys) {
    if (body[k] !== undefined) return body[k];
  }
  return undefined;
};

const validateTitle = (value) => {
  const title = String(value === undefined || value === null ? '' : value).trim();
  if (!title) return { error: 'Tiêu đề banner không được để trống' };
  if (title.length < 3 || title.length > 150) {
    return { error: 'Tiêu đề banner phải từ 3 đến 150 ký tự' };
  }
  return { value: title };
};

const validateLink = (value) => {
  if (value === undefined || value === null || String(value).trim() === '') return { value: null };
  const link = String(value).trim();
  const internal = /^\/(?!\/)\S*$/.test(link);
  const external = /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(link);
  if (!internal && !external) {
    return { error: 'Liên kết không hợp lệ (phải bắt đầu bằng "/", "http://" hoặc "https://")' };
  }
  return { value: link };
};

const isValidImageUrl = (value) => /^https?:\/\/\S+$/i.test(value) || /^\/\S+$/.test(value);

/**
 * Helper chuẩn hóa dữ liệu banner trả về
 */
const formatBanner = (row) => ({
  MaBanner: Number(row.MaBanner),
  TieuDe: row.TieuDe,
  MoTaNgan: row.MoTaNgan || null,
  HinhAnh: row.HinhAnh,
  LienKetDich: row.LienKetDich || null,
  LoaiBanner: normalizeBannerType(row.LoaiBanner, 'Chinh') || 'Chinh',
  ThuTuHienThi: Number(row.ThuTuHienThi),
  TrangThai: Number(row.TrangThai) === 1 ? 1 : 0,
  NgayTao: row.NgayTao
});

/**
 * Helper đọc bộ lọc LoaiBanner tùy chọn từ query (?loai=... hoặc ?LoaiBanner=...)
 */
const parseBannerTypeFilter = (query = {}) => {
  const rawType = query.loai !== undefined ? query.loai : query.LoaiBanner;
  if (rawType === undefined || rawType === null) return { hasFilter: false, value: null };
  const trimmed = String(rawType).trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') return { hasFilter: false, value: null };
  const parsed = normalizeBannerType(trimmed, null);
  return { hasFilter: true, value: parsed };
};

/**
 * Helper chuẩn hóa giá trị TrangThai (1 hoặc 0)
 */
const parseStatusFlag = (value, defaultValue = 1) => {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value ? 1 : 0;
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'active', 'hienthi'].includes(normalized)) return 1;
  if (['0', 'false', 'inactive', 'an'].includes(normalized)) return 0;
  return null;
};

/**
 * Public API: GET /api/v1/banners/active
 * Lấy danh sách banner đang kích hoạt (TrangThai = 1), hỗ trợ lọc tùy chọn theo LoaiBanner (?loai=Chinh|Phu)
 */
const getActiveBanners = async (req, res, next) => {
  try {
    const typeFilter = parseBannerTypeFilter(req.query);
    if (typeFilter.hasFilter && !typeFilter.value) {
      return res.status(400).json({
        success: false,
        message: "Loại banner không hợp lệ (chỉ nhận 'Chinh' hoặc 'Phu')"
      });
    }

    const conditions = ['TrangThai = 1'];
    const params = [];

    if (typeFilter.hasFilter && typeFilter.value) {
      conditions.push('LoaiBanner = ?');
      params.push(typeFilter.value);
    }

    const [rows] = await pool.query(
      `SELECT ${BANNER_COLUMNS}
       FROM banner
       WHERE ${conditions.join(' AND ')}
       ORDER BY LoaiBanner ASC, ThuTuHienThi ASC, MaBanner ASC`,
      params
    );

    const banners = rows.map(formatBanner);

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách banner hiển thị thành công',
      data: banners
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin API: GET /api/v1/admin/banners
 * Lấy toàn bộ danh sách banner, hỗ trợ lọc tùy chọn theo LoaiBanner (?loai=Chinh|Phu)
 */
const getAllBanners = async (req, res, next) => {
  try {
    const typeFilter = parseBannerTypeFilter(req.query);
    if (typeFilter.hasFilter && !typeFilter.value) {
      return res.status(400).json({
        success: false,
        message: "Loại banner không hợp lệ (chỉ nhận 'Chinh' hoặc 'Phu')"
      });
    }

    const whereClause = typeFilter.hasFilter && typeFilter.value ? 'WHERE LoaiBanner = ?' : '';
    const params = typeFilter.hasFilter && typeFilter.value ? [typeFilter.value] : [];

    const [rows] = await pool.query(
      `SELECT ${BANNER_COLUMNS}
       FROM banner
       ${whereClause}
       ORDER BY LoaiBanner ASC, ThuTuHienThi ASC, MaBanner DESC`,
      params
    );

    const banners = rows.map((row, index) => ({
      STT: index + 1,
      ...formatBanner(row)
    }));

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách banner thành công',
      data: banners
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin API: POST /api/v1/admin/banners
 * Thêm banner mới (upload ảnh lên Cloudinary qua Multer)
 */
const createBanner = async (req, res, next) => {
  try {
    const { MoTaNgan, TrangThai } = req.body;
    const LienKetDich = pickField(req.body, 'LienKetDich', 'LienKet');
    const ThuTuHienThi = pickField(req.body, 'ThuTuHienThi', 'ThuTu');
    const LoaiBanner = pickField(req.body, 'LoaiBanner', 'loaiBanner');

    const titleCheck = validateTitle(req.body.TieuDe);
    if (titleCheck.error) {
      return res.status(400).json({ success: false, message: titleCheck.error });
    }

    const rawImage = pickField(req.body, 'HinhAnh', 'AnhBanner');
    const hinhAnhUrl = req.file?.path
      ? req.file.path
      : rawImage && String(rawImage).trim()
        ? String(rawImage).trim()
        : null;

    if (!hinhAnhUrl) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng tải lên hình ảnh banner'
      });
    }
    if (!req.file?.path && !isValidImageUrl(hinhAnhUrl)) {
      return res.status(400).json({
        success: false,
        message: 'URL ảnh banner không hợp lệ'
      });
    }

    const linkCheck = validateLink(LienKetDich);
    if (linkCheck.error) {
      return res.status(400).json({ success: false, message: linkCheck.error });
    }

    if (LoaiBanner === undefined || LoaiBanner === null || String(LoaiBanner).trim() === '') {
      return res.status(400).json({
        success: false,
        message: "Loại banner là bắt buộc (chỉ nhận 'Chinh' hoặc 'Phu')"
      });
    }
    const bannerType = normalizeBannerType(LoaiBanner, null);
    if (!bannerType) {
      return res.status(400).json({
        success: false,
        message: "Loại banner không hợp lệ (chỉ nhận 'Chinh' hoặc 'Phu')"
      });
    }

    let orderIndex = 1;
    if (ThuTuHienThi !== undefined && ThuTuHienThi !== null && String(ThuTuHienThi).trim() !== '') {
      orderIndex = Number(ThuTuHienThi);
      if (!Number.isInteger(orderIndex) || orderIndex < 0) {
        return res.status(400).json({
          success: false,
          message: 'Thứ tự hiển thị phải là số nguyên không âm'
        });
      }
    }

    const statusFlag = parseStatusFlag(TrangThai, 1);
    if (statusFlag === null) {
      return res.status(400).json({
        success: false,
        message: 'Trạng thái banner không hợp lệ (chỉ nhận 0 hoặc 1)'
      });
    }

    const title = titleCheck.value;
    const shortDesc =
      MoTaNgan !== undefined && MoTaNgan !== null && String(MoTaNgan).trim() !== ''
        ? String(MoTaNgan).trim()
        : null;
    const targetLink = linkCheck.value;

    const [result] = await pool.query(
      `INSERT INTO banner (TieuDe, MoTaNgan, HinhAnh, LienKetDich, LoaiBanner, ThuTuHienThi, TrangThai, NgayTao)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [title, shortDesc, hinhAnhUrl, targetLink, bannerType, orderIndex, statusFlag]
    );

    const [createdRows] = await pool.query(
      `SELECT ${BANNER_COLUMNS}
       FROM banner
       WHERE MaBanner = ?`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Thêm banner mới thành công',
      data: formatBanner(createdRows[0])
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin API: PUT /api/v1/admin/banners/:id
 * Cập nhật tiêu đề, mô tả, liên kết đích, loại banner, thứ tự và ảnh (nếu có file mới)
 */
const updateBanner = async (req, res, next) => {
  try {
    const bannerId = Number(req.params.id);
    if (!Number.isInteger(bannerId) || bannerId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã banner không hợp lệ'
      });
    }

    const [existingRows] = await pool.query(
      `SELECT ${BANNER_COLUMNS}
       FROM banner
       WHERE MaBanner = ?`,
      [bannerId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy banner'
      });
    }

    const current = existingRows[0];
    const { TieuDe, MoTaNgan, TrangThai } = req.body;
    const LienKetDich = pickField(req.body, 'LienKetDich', 'LienKet');
    const ThuTuHienThi = pickField(req.body, 'ThuTuHienThi', 'ThuTu');
    const LoaiBanner = pickField(req.body, 'LoaiBanner', 'loaiBanner');

    let updatedTitle = current.TieuDe;
    if (TieuDe !== undefined) {
      const titleCheck = validateTitle(TieuDe);
      if (titleCheck.error) {
        return res.status(400).json({ success: false, message: titleCheck.error });
      }
      updatedTitle = titleCheck.value;
    }

    const updatedDesc =
      MoTaNgan !== undefined
        ? MoTaNgan !== null && String(MoTaNgan).trim() !== ''
          ? String(MoTaNgan).trim()
          : null
        : current.MoTaNgan;

    let updatedLink = current.LienKetDich;
    if (LienKetDich !== undefined) {
      const linkCheck = validateLink(LienKetDich);
      if (linkCheck.error) {
        return res.status(400).json({ success: false, message: linkCheck.error });
      }
      updatedLink = linkCheck.value;
    }

    const rawBannerType = LoaiBanner;
    let updatedBannerType = normalizeBannerType(current.LoaiBanner, 'Chinh') || 'Chinh';
    if (rawBannerType !== undefined && rawBannerType !== null && String(rawBannerType).trim() !== '') {
      const parsedType = normalizeBannerType(rawBannerType, null);
      if (!parsedType) {
        return res.status(400).json({
          success: false,
          message: "Loại banner không hợp lệ (chỉ nhận 'Chinh' hoặc 'Phu')"
        });
      }
      updatedBannerType = parsedType;
    }

    let updatedOrder = Number(current.ThuTuHienThi);
    if (ThuTuHienThi !== undefined && ThuTuHienThi !== null && String(ThuTuHienThi).trim() !== '') {
      updatedOrder = Number(ThuTuHienThi);
      if (!Number.isInteger(updatedOrder) || updatedOrder < 0) {
        return res.status(400).json({
          success: false,
          message: 'Thứ tự hiển thị phải là số nguyên không âm'
        });
      }
    }

    let updatedStatus = Number(current.TrangThai) === 1 ? 1 : 0;
    if (TrangThai !== undefined && TrangThai !== null && String(TrangThai).trim() !== '') {
      const parsedStatus = parseStatusFlag(TrangThai, updatedStatus);
      if (parsedStatus === null) {
        return res.status(400).json({
          success: false,
          message: 'Trạng thái banner không hợp lệ (chỉ nhận 0 hoặc 1)'
        });
      }
      updatedStatus = parsedStatus;
    }

    let updatedImage = current.HinhAnh;
    if (req.file?.path) {
      updatedImage = req.file.path;
    } else {
      const rawImage = pickField(req.body, 'HinhAnh', 'AnhBanner');
      if (rawImage !== undefined && rawImage !== null && String(rawImage).trim() !== '') {
        const imgUrl = String(rawImage).trim();
        if (!isValidImageUrl(imgUrl)) {
          return res.status(400).json({ success: false, message: 'URL ảnh banner không hợp lệ' });
        }
        updatedImage = imgUrl;
      }
    }

    await pool.query(
      `UPDATE banner
       SET TieuDe = ?, MoTaNgan = ?, HinhAnh = ?, LienKetDich = ?, LoaiBanner = ?, ThuTuHienThi = ?, TrangThai = ?
       WHERE MaBanner = ?`,
      [
        updatedTitle,
        updatedDesc,
        updatedImage,
        updatedLink,
        updatedBannerType,
        updatedOrder,
        updatedStatus,
        bannerId
      ]
    );

    const [updatedRows] = await pool.query(
      `SELECT ${BANNER_COLUMNS}
       FROM banner
       WHERE MaBanner = ?`,
      [bannerId]
    );

    return res.status(200).json({
      success: true,
      message: 'Cập nhật banner thành công',
      data: formatBanner(updatedRows[0])
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin API: PATCH /api/v1/admin/banners/:id/toggle
 * Đảo trạng thái TrangThai (1 <-> 0)
 */
const toggleBannerStatus = async (req, res, next) => {
  try {
    const bannerId = Number(req.params.id);
    if (!Number.isInteger(bannerId) || bannerId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã banner không hợp lệ'
      });
    }

    const [existingRows] = await pool.query(
      `SELECT ${BANNER_COLUMNS}
       FROM banner
       WHERE MaBanner = ?`,
      [bannerId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy banner'
      });
    }

    const currentStatus = Number(existingRows[0].TrangThai) === 1 ? 1 : 0;
    const newStatus = currentStatus === 1 ? 0 : 1;

    await pool.query(
      `UPDATE banner SET TrangThai = ? WHERE MaBanner = ?`,
      [newStatus, bannerId]
    );

    return res.status(200).json({
      success: true,
      message: newStatus === 1 ? 'Đã bật hiển thị banner' : 'Đã ẩn banner',
      data: formatBanner({
        ...existingRows[0],
        TrangThai: newStatus
      })
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin API: DELETE /api/v1/admin/banners/:id
 * Xóa banner
 */
const deleteBanner = async (req, res, next) => {
  try {
    const bannerId = Number(req.params.id);
    if (!Number.isInteger(bannerId) || bannerId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã banner không hợp lệ'
      });
    }

    const [existingRows] = await pool.query(
      `SELECT MaBanner FROM banner WHERE MaBanner = ?`,
      [bannerId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy banner'
      });
    }

    await pool.query(`DELETE FROM banner WHERE MaBanner = ?`, [bannerId]);

    return res.status(200).json({
      success: true,
      message: 'Xóa banner thành công',
      data: {
        MaBanner: bannerId
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  uploadBannerImage,
  getActiveBanners,
  getAllBanners,
  createBanner,
  updateBanner,
  toggleBannerStatus,
  deleteBanner
};
