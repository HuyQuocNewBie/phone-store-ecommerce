-- ============================================================================
-- SCRIPT KHỞI TẠO VÀ CẬP NHẬT CƠ SỞ DỮ LIỆU PHONE STORE E-COMMERCE
-- Tương thích: MySQL 8.0+ / MariaDB 10.4+
-- Bảng mã: utf8mb4 / utf8mb4_unicode_ci
-- ============================================================================

SET FOREIGN_KEY_CHECKS = 0;
SET NAMES utf8mb4;

-- ============================================================================
-- 1. BẢNG DANH MỤC & PHÂN QUYỀN
-- ============================================================================

-- 1.1 Bảng Vai Trò Người Dùng
CREATE TABLE `vaitro` (
  `MaVaiTro` int(11) NOT NULL AUTO_INCREMENT,
  `TenVaiTro` varchar(50) NOT NULL,
  PRIMARY KEY (`MaVaiTro`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.2 Bảng Loại Sản Phẩm
CREATE TABLE `loaisanpham` (
  `MaLoaiSanPham` int(11) NOT NULL AUTO_INCREMENT,
  `TenLoaiSanPham` varchar(100) NOT NULL,
  PRIMARY KEY (`MaLoaiSanPham`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.3 Bảng Nhà Sản Xuất (Thương hiệu máy)
CREATE TABLE `nhasanxuat` (
  `MaNhaSanXuat` int(11) NOT NULL AUTO_INCREMENT,
  `TenNhaSanXuat` varchar(100) NOT NULL,
  `DiaChi` varchar(255) NOT NULL,
  `SoDienThoai` varchar(20) NOT NULL,
  `Email` varchar(100) NOT NULL,
  PRIMARY KEY (`MaNhaSanXuat`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.3b Bảng Nhà Cung Cấp (Đối tác phân phối - tách bạch khỏi Nhà sản xuất)
CREATE TABLE IF NOT EXISTS `nhacungcap` (
  `MaNhaCungCap` int(11) NOT NULL AUTO_INCREMENT,
  `TenNhaCungCap` varchar(150) NOT NULL,
  `MaSoThue` varchar(50) DEFAULT NULL,
  `NguoiLienHe` varchar(100) DEFAULT NULL,
  `SoDienThoai` varchar(20) NOT NULL,
  `Email` varchar(100) NOT NULL,
  `DiaChi` varchar(255) NOT NULL,
  `TrangThai` tinyint(1) NOT NULL DEFAULT 1 COMMENT '1: Đang hợp tác, 0: Ngừng hợp tác',
  `NgayTao` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MaNhaCungCap`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.3c Bảng Trung Gian Nhà Cung Cấp - Nhà Sản Xuất (Định nghĩa NCC phân phối hãng nào)
CREATE TABLE IF NOT EXISTS `nhacungcap_nhasanxuat` (
  `MaNhaCungCap` int(11) NOT NULL,
  `MaNhaSanXuat` int(11) NOT NULL,
  PRIMARY KEY (`MaNhaCungCap`, `MaNhaSanXuat`),
  KEY `idx_ncc_nsx_nhasanxuat` (`MaNhaSanXuat`),
  CONSTRAINT `fk_ncc_nsx_nhacungcap` FOREIGN KEY (`MaNhaCungCap`) REFERENCES `nhacungcap` (`MaNhaCungCap`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ncc_nsx_nhasanxuat` FOREIGN KEY (`MaNhaSanXuat`) REFERENCES `nhasanxuat` (`MaNhaSanXuat`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.4 Bảng Phương Thức Thanh Toán
CREATE TABLE `phuongthucthanhtoan` (
  `MaPhuongThucThanhToan` int(11) NOT NULL AUTO_INCREMENT,
  `TenPhuongThucThanhToan` varchar(255) NOT NULL,
  PRIMARY KEY (`MaPhuongThucThanhToan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.5 Bảng Trạng Thái Thanh Toán
CREATE TABLE `trangthaithanhtoan` (
  `MaTrangThaiThanhToan` int(11) NOT NULL AUTO_INCREMENT,
  `TenTrangThai` varchar(255) NOT NULL,
  PRIMARY KEY (`MaTrangThaiThanhToan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.6 Bảng Mã Giảm Giá (Voucher) - Hỗ trợ nhóm voucher (GiamGiaDon / FreeShip) và giảm tối đa
CREATE TABLE `voucher` (
  `MaVoucher` int(11) NOT NULL AUTO_INCREMENT,
  `Code` varchar(50) NOT NULL,
  `NhomVoucher` enum('GiamGiaDon','FreeShip') NOT NULL DEFAULT 'GiamGiaDon',
  `GiaTriGiam` decimal(18,2) NOT NULL,
  `LoaiGiam` enum('tien','phantram','freeship') NOT NULL,
  `GiamToiDa` decimal(18,2) DEFAULT NULL,
  `GiaTriToiThieu` decimal(18,2) DEFAULT 0.00,
  `SoLuong` int(11) NOT NULL DEFAULT 0,
  `NgayHetHan` datetime NOT NULL,
  `TrangThai` tinyint(1) NOT NULL DEFAULT 1 COMMENT '1: Hoạt động, 0: Vô hiệu hóa',
  PRIMARY KEY (`MaVoucher`),
  UNIQUE KEY `Code` (`Code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. BẢNG NGƯỜI DÙNG & ĐỊA CHỈ
-- ============================================================================

-- 2.1 Bảng Người Dùng
CREATE TABLE `nguoidung` (
  `MaNguoiDung` int(11) NOT NULL AUTO_INCREMENT,
  `TaiKhoan` varchar(50) NOT NULL,
  `MatKhau` varchar(255) NOT NULL,
  `Email` varchar(100) NOT NULL,
  `AnhDaiDien` varchar(255) DEFAULT NULL,
  `GioiTinh` enum('Nam','Nữ') DEFAULT NULL,
  `NgaySinh` date DEFAULT NULL,
  `SoDienThoai` varchar(20) DEFAULT NULL,
  `DiaChi` varchar(255) DEFAULT NULL,
  `MaVaiTro` int(11) NOT NULL,
  `MaNhaCungCap` int(11) DEFAULT NULL COMMENT 'Liên kết nhà cung cấp (nhacungcap.MaNhaCungCap) cho tài khoản Supplier',
  `NgayCapNhatMatKhau` datetime DEFAULT NULL,
  PRIMARY KEY (`MaNguoiDung`),
  UNIQUE KEY `Email` (`Email`),
  KEY `MaVaiTro` (`MaVaiTro`),
  KEY `idx_nguoidung_nhacungcap` (`MaNhaCungCap`),
  CONSTRAINT `NguoiDung_ibfk_1` FOREIGN KEY (`MaVaiTro`) REFERENCES `vaitro` (`MaVaiTro`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_nguoidung_nhacungcap` FOREIGN KEY (`MaNhaCungCap`) REFERENCES `nhacungcap` (`MaNhaCungCap`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2.2 Bảng Sổ Địa Chỉ
CREATE TABLE `sodiachi` (
  `MaDiaChi` int(11) NOT NULL AUTO_INCREMENT,
  `MaNguoiDung` int(11) NOT NULL,
  `TenGoiNho` varchar(50) DEFAULT NULL,
  `TinhThanh` varchar(100) DEFAULT NULL,
  `QuanHuyen` varchar(100) DEFAULT NULL,
  `PhuongXa` varchar(100) DEFAULT NULL,
  `DiaChiNha` varchar(255) DEFAULT NULL,
  `LaMacDinh` tinyint(1) DEFAULT 0,
  PRIMARY KEY (`MaDiaChi`),
  KEY `MaNguoiDung` (`MaNguoiDung`),
  CONSTRAINT `sodiachi_ibfk_1` FOREIGN KEY (`MaNguoiDung`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3. BẢNG SẢN PHẨM & THÔNG SỐ
-- ============================================================================

-- 3.1 Bảng Sản Phẩm (Bổ sung NhomSanPham, DungLuong, MauSac, TrangThai)
CREATE TABLE `sanpham` (
  `MaSanPham` int(11) NOT NULL AUTO_INCREMENT,
  `TenSanPham` varchar(255) NOT NULL,
  `NhomSanPham` varchar(100) DEFAULT NULL COMMENT 'Mã nhóm sản phẩm gom các phiên bản cùng dòng máy khác dung lượng (VD: IPHONE-18-PRO-MAX)',
  `Anh` varchar(255) DEFAULT NULL,
  `Gia` decimal(18,2) NOT NULL,
  `TonKho` int(11) DEFAULT 0,
  `DungLuong` varchar(50) DEFAULT NULL COMMENT 'Dung lượng lưu trữ (e.g. 128GB, 256GB, 1TB)',
  `MauSac` varchar(50) DEFAULT NULL COMMENT 'Màu sắc sản phẩm',
  `TrangThai` enum('DangBan','NgungBan','HetHang') NOT NULL DEFAULT 'DangBan' COMMENT 'Trạng thái kinh doanh sản phẩm',
  `MoTa` text DEFAULT NULL,
  `MaLoaiSanPham` int(11) DEFAULT NULL,
  `MaNhaSanXuat` int(11) DEFAULT NULL,
  `IsDeleted` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'Xóa mềm: 1 = đã xóa (ẩn khỏi mọi danh sách, giữ lịch sử giao dịch)',
  PRIMARY KEY (`MaSanPham`),
  KEY `idx_sanpham_nhomsanpham` (`NhomSanPham`),
  KEY `idx_sanpham_isdeleted` (`IsDeleted`),
  KEY `MaLoaiSanPham` (`MaLoaiSanPham`),
  KEY `MaNhaSanXuat` (`MaNhaSanXuat`),
  CONSTRAINT `SanPham_ibfk_1` FOREIGN KEY (`MaLoaiSanPham`) REFERENCES `loaisanpham` (`MaLoaiSanPham`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `SanPham_ibfk_2` FOREIGN KEY (`MaNhaSanXuat`) REFERENCES `nhasanxuat` (`MaNhaSanXuat`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3.2 Bảng Biến Thể Sản Phẩm (SKU theo màu sắc & dung lượng)
CREATE TABLE `sanpham_bienthe` (
  `MaBienThe` int(11) NOT NULL AUTO_INCREMENT,
  `MaSanPham` int(11) NOT NULL,
  `MaSKU` varchar(100) NOT NULL,
  `MauSac` varchar(50) DEFAULT NULL,
  `DungLuong` varchar(50) DEFAULT NULL,
  `AnhBienThe` varchar(255) DEFAULT NULL COMMENT 'Ảnh riêng theo màu sắc biến thể (dùng sanpham.Anh nếu NULL)',
  `GiaBan` decimal(18,2) NOT NULL,
  `GiaNhapGanNhat` decimal(18,2) NOT NULL DEFAULT 0.00,
  `TonKho` int(11) NOT NULL DEFAULT 0,
  `TrangThai` enum('DangBan','HetHang','NgungBan') NOT NULL DEFAULT 'DangBan',
  `IsDeleted` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'Xóa mềm: 1 = đã xóa (ẩn khỏi mọi danh sách, giữ lịch sử giao dịch)',
  PRIMARY KEY (`MaBienThe`),
  UNIQUE KEY `MaSKU` (`MaSKU`),
  KEY `idx_bienthe_sanpham` (`MaSanPham`),
  KEY `idx_sanpham_bienthe_isdeleted` (`IsDeleted`),
  CONSTRAINT `fk_bienthe_sanpham` FOREIGN KEY (`MaSanPham`) REFERENCES `sanpham` (`MaSanPham`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3.3 Bảng Thông Số Kỹ Thuật
CREATE TABLE `thongsokythuat` (
  `MaThongSo` int(11) NOT NULL AUTO_INCREMENT,
  `MaSanPham` int(11) NOT NULL,
  `NhomThongSo` varchar(255) DEFAULT 'Chung',
  `TenThongSo` varchar(100) NOT NULL,
  `GiaTri` varchar(255) NOT NULL,
  PRIMARY KEY (`MaThongSo`),
  KEY `MaSanPham` (`MaSanPham`),
  CONSTRAINT `fk_thongso_sanpham` FOREIGN KEY (`MaSanPham`) REFERENCES `sanpham` (`MaSanPham`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3.4 Bảng Sản Phẩm Yêu Thích
CREATE TABLE `sanphamyeuthich` (
  `MaYeuThich` int(11) NOT NULL AUTO_INCREMENT,
  `MaNguoiDung` int(11) NOT NULL,
  `MaSanPham` int(11) NOT NULL,
  `NgayThem` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`MaYeuThich`),
  UNIQUE KEY `MaNguoiDung_MaSanPham` (`MaNguoiDung`,`MaSanPham`),
  KEY `MaSanPham` (`MaSanPham`),
  CONSTRAINT `sanphamyeuthich_ibfk_1` FOREIGN KEY (`MaNguoiDung`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `sanphamyeuthich_ibfk_2` FOREIGN KEY (`MaSanPham`) REFERENCES `sanpham` (`MaSanPham`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3.5 Bảng Giỏ Hàng
CREATE TABLE `giohang` (
  `MaGioHang` int(11) NOT NULL AUTO_INCREMENT,
  `MaNguoiDung` int(11) NOT NULL,
  `MaSanPham` int(11) NOT NULL,
  `MaBienThe` int(11) DEFAULT NULL,
  `SoLuong` int(11) NOT NULL CHECK (`SoLuong` > 0),
  `DungLuong` varchar(50) DEFAULT NULL,
  `MauSac` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`MaGioHang`),
  KEY `MaNguoiDung` (`MaNguoiDung`),
  KEY `MaSanPham` (`MaSanPham`),
  KEY `idx_giohang_bienthe` (`MaBienThe`),
  CONSTRAINT `GioHang_ibfk_1` FOREIGN KEY (`MaNguoiDung`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `GioHang_ibfk_2` FOREIGN KEY (`MaSanPham`) REFERENCES `sanpham` (`MaSanPham`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_giohang_bienthe` FOREIGN KEY (`MaBienThe`) REFERENCES `sanpham_bienthe` (`MaBienThe`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=50 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 4. BẢNG ĐÁNH GIÁ, ĐƠN HÀNG & THANH TOÁN
-- ============================================================================

-- 4.1 Bảng Đánh Giá Sản Phẩm
CREATE TABLE `danhgia` (
  `MaDanhGia` int(11) NOT NULL AUTO_INCREMENT,
  `MaSanPham` int(11) NOT NULL,
  `MaNguoiDung` int(11) NOT NULL,
  `SoSao` tinyint(4) NOT NULL,
  `NoiDung` text NOT NULL,
  `NgayDanhGia` datetime DEFAULT current_timestamp(),
  `Anh` text DEFAULT NULL,
  `ChiTietDanhGia` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`ChiTietDanhGia`)),
  `SoLuotThich` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`MaDanhGia`),
  KEY `MaSanPham` (`MaSanPham`),
  KEY `MaNguoiDung` (`MaNguoiDung`),
  CONSTRAINT `danhgia_ibfk_1` FOREIGN KEY (`MaSanPham`) REFERENCES `sanpham` (`MaSanPham`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `danhgia_ibfk_2` FOREIGN KEY (`MaNguoiDung`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4.2 Bảng Trả Lời Đánh Giá
CREATE TABLE `danhgia_traloi` (
  `MaTraLoi` int(11) NOT NULL AUTO_INCREMENT,
  `MaDanhGia` int(11) NOT NULL,
  `MaNguoiDung` int(11) NOT NULL,
  `NoiDung` text NOT NULL,
  `NgayTraLoi` datetime NOT NULL DEFAULT current_timestamp(),
  `SoLuotThich` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`MaTraLoi`),
  KEY `idx_madanhgiatraloi` (`MaDanhGia`),
  KEY `MaNguoiDung` (`MaNguoiDung`),
  CONSTRAINT `danhgia_traloi_ibfk_1` FOREIGN KEY (`MaDanhGia`) REFERENCES `danhgia` (`MaDanhGia`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `danhgia_traloi_ibfk_2` FOREIGN KEY (`MaNguoiDung`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4.3 Bảng Đơn Hàng
CREATE TABLE `donhang` (
  `MaDonHang` int(11) NOT NULL AUTO_INCREMENT,
  `MaNguoiDung` int(11) DEFAULT NULL,
  `NgayMuaHang` datetime DEFAULT current_timestamp(),
  `TrangThaiDonHang` varchar(255) NOT NULL,
  `MaVoucher` int(11) DEFAULT NULL,
  `DiaChiGiaoHang` varchar(255) DEFAULT NULL,
  `GhiChu` text DEFAULT NULL,
  `SoDienThoai` varchar(15) DEFAULT NULL,
  `TenNguoiNhan` varchar(100) DEFAULT NULL,
  `TongTien` decimal(18,2) NOT NULL,
  `PhiShip` decimal(10,2) NOT NULL DEFAULT 0.00,
  `SoTienGiam` decimal(18,2) DEFAULT 0.00,
  `MaShipper` int(11) DEFAULT NULL COMMENT 'Nhân viên giao hàng phụ trách đơn (nguoidung.MaNguoiDung)',
  `AnhBangChungGiao` varchar(255) DEFAULT NULL COMMENT 'Ảnh bằng chứng giao hàng do Shipper tải lên',
  `NgayGiaoThanhCong` datetime DEFAULT NULL COMMENT 'Thời điểm Shipper xác nhận giao hàng thành công',
  PRIMARY KEY (`MaDonHang`),
  KEY `MaNguoiDung` (`MaNguoiDung`),
  KEY `fk_donhang_voucher` (`MaVoucher`),
  KEY `idx_donhang_shipper` (`MaShipper`),
  CONSTRAINT `DonHang_ibfk_1` FOREIGN KEY (`MaNguoiDung`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_donhang_voucher` FOREIGN KEY (`MaVoucher`) REFERENCES `voucher` (`MaVoucher`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_donhang_shipper` FOREIGN KEY (`MaShipper`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4.4 Bảng Chi Tiết Đơn Hàng
CREATE TABLE `chitietdonhang` (
  `MaChiTietDonHang` int(11) NOT NULL AUTO_INCREMENT,
  `MaDonHang` int(11) NOT NULL,
  `MaSanPham` int(11) NOT NULL,
  `MaBienThe` int(11) DEFAULT NULL,
  `SoLuong` int(11) NOT NULL CHECK (`SoLuong` > 0),
  `DonGia` decimal(18,2) NOT NULL,
  `TongGia` decimal(18,2) GENERATED ALWAYS AS (`SoLuong` * `DonGia`) STORED,
  `DungLuong` varchar(50) DEFAULT NULL,
  `MauSac` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`MaChiTietDonHang`),
  KEY `MaDonHang` (`MaDonHang`),
  KEY `MaSanPham` (`MaSanPham`),
  KEY `idx_chitietdonhang_bienthe` (`MaBienThe`),
  CONSTRAINT `ChiTietDonHang_ibfk_1` FOREIGN KEY (`MaDonHang`) REFERENCES `donhang` (`MaDonHang`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ChiTietDonHang_ibfk_2` FOREIGN KEY (`MaSanPham`) REFERENCES `sanpham` (`MaSanPham`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_chitietdonhang_bienthe` FOREIGN KEY (`MaBienThe`) REFERENCES `sanpham_bienthe` (`MaBienThe`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=52 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4.4b Bảng Liên Kết Đơn Hàng - Voucher (Hỗ trợ áp dụng nhiều voucher / cộng dồn FreeShip)
CREATE TABLE `donhang_voucher` (
  `MaDonHang` int(11) NOT NULL,
  `MaVoucher` int(11) NOT NULL,
  `SoTienGiam` decimal(18,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`MaDonHang`, `MaVoucher`),
  KEY `idx_donhang_voucher_voucher` (`MaVoucher`),
  CONSTRAINT `fk_donhang_voucher_donhang` FOREIGN KEY (`MaDonHang`) REFERENCES `donhang` (`MaDonHang`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_donhang_voucher_voucher` FOREIGN KEY (`MaVoucher`) REFERENCES `voucher` (`MaVoucher`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4.5 Bảng Giao Dịch Thanh Toán
CREATE TABLE `thanhtoan` (
  `MaThanhToan` int(11) NOT NULL AUTO_INCREMENT,
  `MaDonHang` int(11) NOT NULL,
  `MaNguoiDung` int(11) NOT NULL,
  `SoTien` decimal(18,2) NOT NULL,
  `NgayThanhToan` datetime DEFAULT CURRENT_TIMESTAMP,
  `MaTrangThaiThanhToan` int(11) NOT NULL,
  `MaPhuongThucThanhToan` int(11) NOT NULL,
  PRIMARY KEY (`MaThanhToan`),
  KEY `MaDonHang` (`MaDonHang`),
  KEY `MaNguoiDung` (`MaNguoiDung`),
  KEY `MaTrangThaiThanhToan` (`MaTrangThaiThanhToan`),
  KEY `MaPhuongThucThanhToan` (`MaPhuongThucThanhToan`),
  CONSTRAINT `ThanhToan_ibfk_1` FOREIGN KEY (`MaDonHang`) REFERENCES `donhang` (`MaDonHang`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ThanhToan_ibfk_2` FOREIGN KEY (`MaNguoiDung`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ThanhToan_ibfk_3` FOREIGN KEY (`MaTrangThaiThanhToan`) REFERENCES `trangthaithanhtoan` (`MaTrangThaiThanhToan`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ThanhToan_ibfk_4` FOREIGN KEY (`MaPhuongThucThanhToan`) REFERENCES `phuongthucthanhtoan` (`MaPhuongThucThanhToan`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4.6 Bảng Lịch Sử Mua Hàng
CREATE TABLE `lichsumuahang` (
  `MaLichSuMuaHang` int(11) NOT NULL AUTO_INCREMENT,
  `MaNguoiDung` int(11) NOT NULL,
  `MaDonHang` int(11) NOT NULL,
  `NgayMua` date NOT NULL DEFAULT (curdate()),
  `TongTien` decimal(18,2) NOT NULL,
  `TrangThai` varchar(255) NOT NULL,
  `MaPhuongThucThanhToan` int(11) NOT NULL,
  `MaThanhToan` int(11) DEFAULT NULL,
  PRIMARY KEY (`MaLichSuMuaHang`),
  KEY `MaNguoiDung` (`MaNguoiDung`),
  KEY `MaDonHang` (`MaDonHang`),
  KEY `MaPhuongThucThanhToan` (`MaPhuongThucThanhToan`),
  KEY `MaThanhToan` (`MaThanhToan`),
  CONSTRAINT `LichSuMuaHang_ibfk_1` FOREIGN KEY (`MaNguoiDung`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `LichSuMuaHang_ibfk_2` FOREIGN KEY (`MaDonHang`) REFERENCES `donhang` (`MaDonHang`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `LichSuMuaHang_ibfk_3` FOREIGN KEY (`MaPhuongThucThanhToan`) REFERENCES `phuongthucthanhtoan` (`MaPhuongThucThanhToan`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `LichSuMuaHang_ibfk_4` FOREIGN KEY (`MaThanhToan`) REFERENCES `thanhtoan` (`MaThanhToan`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4.7 Bảng Lịch Sử Sử Dụng Voucher
CREATE TABLE `lichsu_dung_voucher` (
  `MaLichSu` int(11) NOT NULL AUTO_INCREMENT,
  `MaNguoiDung` int(11) DEFAULT NULL,
  `MaVoucher` int(11) DEFAULT NULL,
  `MaDonHang` int(11) DEFAULT NULL,
  `NgaySuDung` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`MaLichSu`),
  KEY `MaNguoiDung` (`MaNguoiDung`),
  KEY `MaVoucher` (`MaVoucher`),
  KEY `MaDonHang` (`MaDonHang`),
  CONSTRAINT `lichsu_dung_voucher_ibfk_1` FOREIGN KEY (`MaNguoiDung`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `lichsu_dung_voucher_ibfk_2` FOREIGN KEY (`MaVoucher`) REFERENCES `voucher` (`MaVoucher`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `lichsu_dung_voucher_ibfk_3` FOREIGN KEY (`MaDonHang`) REFERENCES `donhang` (`MaDonHang`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 5. BẢNG QUẢN LÝ KHO (TẠO MỚI)
-- ============================================================================

-- 5.0a Bảng Đề Xuất Sản Phẩm / Phiên Bản Mới Từ Nhà Cung Cấp (Chào bán cho SmartZone)
CREATE TABLE IF NOT EXISTS `nhacungcap_sanpham_dexuat` (
  `MaDeXuat` int(11) NOT NULL AUTO_INCREMENT,
  `MaNhaCungCap` int(11) NOT NULL COMMENT 'FK -> nhacungcap.MaNhaCungCap',
  `MaNhaSanXuat` int(11) NOT NULL COMMENT 'FK -> nhasanxuat.MaNhaSanXuat',
  `TenSanPham` varchar(255) NOT NULL COMMENT 'VD: iPhone 19 Pro Max 256GB',
  `NhomSanPham` varchar(100) DEFAULT NULL COMMENT 'VD: iPhone 19 Pro Max',
  `DungLuong` varchar(50) NOT NULL COMMENT 'VD: 256GB',
  `MauSac` varchar(100) NOT NULL COMMENT 'VD: Titan Sa Mạc',
  `AnhSanPham` varchar(500) DEFAULT NULL COMMENT 'URL ảnh máy NCC cung cấp',
  `ThongSoTomTat` text DEFAULT NULL COMMENT 'Màn hình, Chip, RAM, Pin, Camera',
  `GiaBaoGiaSi` decimal(15,2) NOT NULL COMMENT 'Đơn giá sỉ NCC chào bán',
  `GiaBanDuKien` decimal(15,2) DEFAULT NULL COMMENT 'Giá bán lẻ dự kiến lưu nháp khi Admin duyệt báo giá',
  `GhiChuNCC` varchar(255) DEFAULT NULL,
  `GhiChuAdmin` varchar(255) DEFAULT NULL COMMENT 'Ghi chú của Admin khi duyệt/xử lý đề xuất',
  `TrangThai` enum('ChoDuyet','DaDuyet','TuChoi') NOT NULL DEFAULT 'ChoDuyet',
  `LyDoTuChoi` varchar(255) DEFAULT NULL,
  `MaSanPhamDaTao` int(11) DEFAULT NULL COMMENT 'Lưu ID sản phẩm khi nhập kho chính thức',
  `MaBienTheDaTao` int(11) DEFAULT NULL COMMENT 'Lưu ID biến thể SKU khi nhập kho chính thức',
  `NgayTao` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`MaDeXuat`),
  KEY `idx_ncc_dexuat_nhacungcap` (`MaNhaCungCap`),
  KEY `idx_ncc_dexuat_nhasanxuat` (`MaNhaSanXuat`),
  KEY `idx_ncc_dexuat_trangthai` (`TrangThai`),
  CONSTRAINT `fk_ncc_dexuat_nhacungcap` FOREIGN KEY (`MaNhaCungCap`) REFERENCES `nhacungcap` (`MaNhaCungCap`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ncc_dexuat_nhasanxuat` FOREIGN KEY (`MaNhaSanXuat`) REFERENCES `nhasanxuat` (`MaNhaSanXuat`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5.0b Bảng Báo Giá Sỉ Của Nhà Cung Cấp (Đơn giá sỉ từng NCC chào bán cho SmartZone theo biến thể SKU hoặc mặt hàng đề xuất mới)
CREATE TABLE IF NOT EXISTS `nhacungcap_banggia` (
  `MaBaoGia` int(11) NOT NULL AUTO_INCREMENT,
  `MaNhaCungCap` int(11) NOT NULL COMMENT 'FK -> nhacungcap.MaNhaCungCap',
  `MaBienThe` int(11) DEFAULT NULL COMMENT 'FK -> sanpham_bienthe.MaBienThe (NULL nếu là mặt hàng đề xuất mới)',
  `MaDeXuat` int(11) DEFAULT NULL COMMENT 'FK -> nhacungcap_sanpham_dexuat.MaDeXuat',
  `GiaBaoGia` decimal(15,2) NOT NULL COMMENT 'Đơn giá sỉ NCC chào bán cho SmartZone',
  `GhiChu` varchar(255) DEFAULT NULL COMMENT 'VD: Giá áp dụng từ lô 5 máy, bảo hành 12 tháng chính hãng',
  `NgayCapNhat` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`MaBaoGia`),
  UNIQUE KEY `uk_ncc_bienthe` (`MaNhaCungCap`, `MaBienThe`),
  UNIQUE KEY `uk_ncc_dexuat` (`MaNhaCungCap`, `MaDeXuat`),
  KEY `idx_ncc_banggia_bienthe` (`MaBienThe`),
  KEY `idx_ncc_banggia_dexuat` (`MaDeXuat`),
  CONSTRAINT `fk_ncc_banggia_nhacungcap` FOREIGN KEY (`MaNhaCungCap`) REFERENCES `nhacungcap` (`MaNhaCungCap`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ncc_banggia_bienthe` FOREIGN KEY (`MaBienThe`) REFERENCES `sanpham_bienthe` (`MaBienThe`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ncc_banggia_dexuat` FOREIGN KEY (`MaDeXuat`) REFERENCES `nhacungcap_sanpham_dexuat` (`MaDeXuat`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5.0c Bảng Đơn Đặt Hàng Nhập Từ Nhà Cung Cấp (Purchase Order - PO)
CREATE TABLE IF NOT EXISTS `dondathang_ncc` (
  `MaDonDatHang` int(11) NOT NULL AUTO_INCREMENT,
  `MaNhaCungCap` int(11) NOT NULL COMMENT 'FK -> nhacungcap.MaNhaCungCap',
  `MaAdminTao` int(11) DEFAULT NULL COMMENT 'FK -> nguoidung.MaNguoiDung',
  `TrangThai` enum('ChoNCCXacNhan','NCCDaXacNhan','NCCDangGiao','NCCDaGiaoKho','DaNhapKho','TuChoi') NOT NULL DEFAULT 'ChoNCCXacNhan',
  `SoHoaDonNCC` varchar(100) DEFAULT NULL,
  `AnhHoaDonNCC` varchar(255) DEFAULT NULL,
  `GhiChuNCC` text DEFAULT NULL,
  `GhiChuAdmin` text DEFAULT NULL,
  `NgayTao` datetime DEFAULT current_timestamp(),
  `NgayXacNhan` datetime DEFAULT NULL COMMENT 'Thời điểm NCC xác nhận đơn đặt hàng',
  `NgayGiaoKho` datetime DEFAULT NULL COMMENT 'Thời điểm NCC giao hàng tới kho',
  `LyDoTuChoi` varchar(255) DEFAULT NULL COMMENT 'Lý do NCC từ chối đơn đặt hàng',
  PRIMARY KEY (`MaDonDatHang`),
  KEY `idx_dondathang_ncc_ncc` (`MaNhaCungCap`),
  KEY `idx_dondathang_ncc_admin` (`MaAdminTao`),
  KEY `idx_dondathang_ncc_trangthai` (`TrangThai`),
  CONSTRAINT `fk_dondathang_ncc_nhacungcap` FOREIGN KEY (`MaNhaCungCap`) REFERENCES `nhacungcap` (`MaNhaCungCap`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_dondathang_ncc_admin` FOREIGN KEY (`MaAdminTao`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5.0d Bảng Chi Tiết Đơn Đặt Hàng Nhập Từ Nhà Cung Cấp
CREATE TABLE IF NOT EXISTS `chitiet_dondathang_ncc` (
  `MaCT` int(11) NOT NULL AUTO_INCREMENT,
  `MaDonDatHang` int(11) NOT NULL,
  `MaBienThe` int(11) DEFAULT NULL COMMENT 'FK -> sanpham_bienthe.MaBienThe (NULL nếu là mặt hàng đề xuất mới)',
  `MaDeXuat` int(11) DEFAULT NULL COMMENT 'FK -> nhacungcap_sanpham_dexuat.MaDeXuat',
  `SoLuongDat` int(11) NOT NULL,
  `DonGiaNhap` decimal(15,2) NOT NULL,
  `SoLuongThucNhan` int(11) NOT NULL DEFAULT 0,
  `SoLuongDatYeuCau` int(11) NOT NULL DEFAULT 0,
  `SoLuongLoi` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`MaCT`),
  KEY `idx_ct_ddh_ncc_don` (`MaDonDatHang`),
  KEY `idx_ct_ddh_ncc_bienthe` (`MaBienThe`),
  KEY `idx_ct_ddh_ncc_dexuat` (`MaDeXuat`),
  CONSTRAINT `fk_ct_ddh_ncc_don` FOREIGN KEY (`MaDonDatHang`) REFERENCES `dondathang_ncc` (`MaDonDatHang`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ct_ddh_ncc_bienthe` FOREIGN KEY (`MaBienThe`) REFERENCES `sanpham_bienthe` (`MaBienThe`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_ct_ddh_ncc_dexuat` FOREIGN KEY (`MaDeXuat`) REFERENCES `nhacungcap_sanpham_dexuat` (`MaDeXuat`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5.1 Bảng Phiếu Nhập Kho
CREATE TABLE `phieunhapkho` (
  `MaPhieuNhap` int(11) NOT NULL AUTO_INCREMENT,
  `MaDonDatHang` int(11) DEFAULT NULL COMMENT 'Liên kết Đơn đặt hàng nhập (PO) từ Nhà cung cấp',
  `MaNhaCungCap` int(11) DEFAULT NULL COMMENT 'Liên kết Nhà cung cấp (nhacungcap.MaNhaCungCap)',
  `MaNhaSanXuat` int(11) DEFAULT NULL,
  `MaNguoiDung` int(11) DEFAULT NULL,
  `NgayNhap` datetime DEFAULT current_timestamp(),
  `TongTienNhap` decimal(18,2) NOT NULL DEFAULT 0.00,
  `GhiChu` text DEFAULT NULL,
  `TrangThai` enum('ChoDuyet','DaDuyet','TuChoi') NOT NULL DEFAULT 'ChoDuyet',
  `MaNguoiDung_Admin` int(11) DEFAULT NULL,
  `NgayDuyet` datetime DEFAULT NULL,
  `LyDoTuChoi` varchar(255) DEFAULT NULL COMMENT 'Lý do Admin từ chối phiếu nhập kho',
  PRIMARY KEY (`MaPhieuNhap`),
  KEY `idx_phieunhapkho_dondathang` (`MaDonDatHang`),
  KEY `idx_phieunhapkho_nhacungcap` (`MaNhaCungCap`),
  KEY `MaNhaSanXuat` (`MaNhaSanXuat`),
  KEY `MaNguoiDung` (`MaNguoiDung`),
  KEY `MaNguoiDung_Admin` (`MaNguoiDung_Admin`),
  CONSTRAINT `fk_phieunhapkho_dondathang` FOREIGN KEY (`MaDonDatHang`) REFERENCES `dondathang_ncc` (`MaDonDatHang`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_phieunhapkho_nhacungcap` FOREIGN KEY (`MaNhaCungCap`) REFERENCES `nhacungcap` (`MaNhaCungCap`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `phieunhapkho_ibfk_1` FOREIGN KEY (`MaNhaSanXuat`) REFERENCES `nhasanxuat` (`MaNhaSanXuat`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `phieunhapkho_ibfk_2` FOREIGN KEY (`MaNguoiDung`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `phieunhapkho_ibfk_3` FOREIGN KEY (`MaNguoiDung_Admin`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5.2 Bảng Chi Tiết Phiếu Nhập Kho
CREATE TABLE `chitietphieunhap` (
  `MaChiTietNhap` int(11) NOT NULL AUTO_INCREMENT,
  `MaPhieuNhap` int(11) NOT NULL,
  `MaSanPham` int(11) NOT NULL,
  `MaBienThe` int(11) DEFAULT NULL,
  `SoLuongNhap` int(11) NOT NULL CHECK (`SoLuongNhap` > 0),
  `DonGiaNhap` decimal(18,2) NOT NULL,
  `ThanhTien` decimal(18,2) GENERATED ALWAYS AS (`SoLuongNhap` * `DonGiaNhap`) STORED,
  PRIMARY KEY (`MaChiTietNhap`),
  KEY `MaPhieuNhap` (`MaPhieuNhap`),
  KEY `MaSanPham` (`MaSanPham`),
  KEY `idx_chitietphieunhap_bienthe` (`MaBienThe`),
  CONSTRAINT `chitietphieunhap_ibfk_1` FOREIGN KEY (`MaPhieuNhap`) REFERENCES `phieunhapkho` (`MaPhieuNhap`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chitietphieunhap_ibfk_2` FOREIGN KEY (`MaSanPham`) REFERENCES `sanpham` (`MaSanPham`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_chitietphieunhap_bienthe` FOREIGN KEY (`MaBienThe`) REFERENCES `sanpham_bienthe` (`MaBienThe`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5.3 Bảng Lịch Sử Tồn Kho
CREATE TABLE `lichsutonkho` (
  `MaLichSuTon` int(11) NOT NULL AUTO_INCREMENT,
  `MaSanPham` int(11) NOT NULL,
  `MaBienThe` int(11) DEFAULT NULL,
  `LoaiBienDong` enum('NhapKho','XuatBan','CapNhatThuCong','HuyDon') NOT NULL,
  `SoLuongThayDoi` int(11) NOT NULL,
  `TonThucTeSauDoi` int(11) NOT NULL,
  `MaThamChieu` int(11) DEFAULT NULL,
  `NgayThucHien` datetime DEFAULT current_timestamp(),
  `GhiChu` text DEFAULT NULL,
  PRIMARY KEY (`MaLichSuTon`),
  KEY `MaSanPham` (`MaSanPham`),
  KEY `idx_lichsutonkho_bienthe` (`MaBienThe`),
  CONSTRAINT `lichsutonkho_ibfk_1` FOREIGN KEY (`MaSanPham`) REFERENCES `sanpham` (`MaSanPham`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_lichsutonkho_bienthe` FOREIGN KEY (`MaBienThe`) REFERENCES `sanpham_bienthe` (`MaBienThe`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5.4 Bảng Phiếu Điều Chỉnh Kho (Quản lý báo lệch kho)
CREATE TABLE IF NOT EXISTS `phieudieuchinhkho` (
  `MaPhieuAdjust` int(11) NOT NULL AUTO_INCREMENT,
  `MaSanPham` int(11) NOT NULL,
  `MaBienThe` int(11) DEFAULT NULL,
  `MaNguoiDung_Kho` int(11) NOT NULL,
  `SoLuongThucTe` int(11) NOT NULL,
  `SoLuongChechLech` int(11) NOT NULL,
  `LyDoGiaiTrinh` text NOT NULL,
  `LyDoTuChoi` text DEFAULT NULL,
  `TrangThai` enum('ChoDuyet','DaDuyet','TuChoi') NOT NULL DEFAULT 'ChoDuyet',
  `MaNguoiDung_Admin` int(11) DEFAULT NULL,
  `NgayTao` datetime DEFAULT current_timestamp(),
  `NgayDuyet` datetime DEFAULT NULL,
  PRIMARY KEY (`MaPhieuAdjust`),
  KEY `MaSanPham` (`MaSanPham`),
  KEY `idx_phieudieuchinhkho_bienthe` (`MaBienThe`),
  KEY `MaNguoiDung_Kho` (`MaNguoiDung_Kho`),
  CONSTRAINT `fk_adjust_sanpham` FOREIGN KEY (`MaSanPham`) REFERENCES `sanpham` (`MaSanPham`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_phieudieuchinhkho_bienthe` FOREIGN KEY (`MaBienThe`) REFERENCES `sanpham_bienthe` (`MaBienThe`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_adjust_kho` FOREIGN KEY (`MaNguoiDung_Kho`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 6. BẢNG ĐỔI TRẢ & DỮ LIỆU VAI TRÒ BỔ SUNG
-- ============================================================================

-- 6.1 Bảng Phiếu Đổi Trả / Yêu Cầu Hoàn Tiền
CREATE TABLE IF NOT EXISTS `phieudoitra` (
  `MaPhieuDoiTra` int(11) NOT NULL AUTO_INCREMENT,
  `MaDonHang` int(11) NOT NULL,
  `MaSanPham` int(11) NOT NULL,
  `MaBienThe` int(11) DEFAULT NULL,
  `MaNguoiDung_User` int(11) NOT NULL,
  `LoaiYeuCau` enum('DoiTraSauGiao','HuyDonOnline') NOT NULL DEFAULT 'DoiTraSauGiao' COMMENT 'Phân loại yêu cầu hoàn tiền: đổi trả sau giao hoặc hủy đơn thanh toán online (VNPay/ZaloPay)',
  `LyDo` text NOT NULL,
  `HinhAnhProof` text DEFAULT NULL,
  `AnhQRHoanTien` varchar(255) DEFAULT NULL,
  `TenNganHang` varchar(100) DEFAULT NULL COMMENT 'Tên ngân hàng nhận hoàn tiền của khách',
  `SoTaiKhoan` varchar(50) DEFAULT NULL COMMENT 'Số tài khoản ngân hàng nhận hoàn tiền',
  `ChuTaiKhoan` varchar(100) DEFAULT NULL COMMENT 'Tên chủ tài khoản nhận hoàn tiền',
  `SoTienHoan` decimal(18,2) DEFAULT NULL COMMENT 'Số tiền hoàn trả thực tế cho khách hàng',
  `AnhBienLaiHoanTien` varchar(255) DEFAULT NULL COMMENT 'Ảnh biên lai chuyển khoản hoàn tiền do Admin tải lên',
  `KetQuaKiemDinh` enum('ChoKiemDinh','Dat','Loi_KhongDat') NOT NULL DEFAULT 'ChoKiemDinh',
  `GhiChuKho` text DEFAULT NULL,
  `TrangThaiHoanTien` enum('ChoDuyet','ChoDuyetHoanTien','DangHoanTien','DaHoanTien','TuChoi') NOT NULL DEFAULT 'ChoDuyet',
  `MaGiaoDichHoanTien` varchar(100) DEFAULT NULL,
  `PhuongThucHoanTien` varchar(100) DEFAULT NULL,
  `GhiChuHoanTien` text DEFAULT NULL,
  `NgayHoanTien` datetime DEFAULT NULL,
  `MaNguoiDung_Admin` int(11) DEFAULT NULL,
  `NgayTao` datetime DEFAULT current_timestamp(),
  `NgayCapNhat` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`MaPhieuDoiTra`),
  KEY `MaDonHang` (`MaDonHang`),
  KEY `MaSanPham` (`MaSanPham`),
  KEY `idx_phieudoitra_bienthe` (`MaBienThe`),
  KEY `MaNguoiDung_User` (`MaNguoiDung_User`),
  CONSTRAINT `fk_doitra_donhang` FOREIGN KEY (`MaDonHang`) REFERENCES `donhang` (`MaDonHang`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_doitra_sanpham` FOREIGN KEY (`MaSanPham`) REFERENCES `sanpham` (`MaSanPham`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_doitra_bienthe` FOREIGN KEY (`MaBienThe`) REFERENCES `sanpham_bienthe` (`MaBienThe`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_doitra_user` FOREIGN KEY (`MaNguoiDung_User`) REFERENCES `nguoidung` (`MaNguoiDung`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 7. BẢNG BANNER & THÔNG BÁO HỆ THỐNG (V2)
-- ============================================================================

-- 7.1 Bảng Banner Quảng Cáo Trang Chủ
CREATE TABLE IF NOT EXISTS `banner` (
  `MaBanner` int(11) NOT NULL AUTO_INCREMENT,
  `TieuDe` varchar(255) NOT NULL,
  `MoTaNgan` varchar(500) DEFAULT NULL,
  `HinhAnh` varchar(255) NOT NULL,
  `LienKetDich` varchar(255) DEFAULT NULL,
  `LoaiBanner` enum('Chinh','Phu') NOT NULL DEFAULT 'Chinh' COMMENT 'Chinh: slider bên trái, Phu: banner dọc bên phải',
  `ThuTuHienThi` int(11) NOT NULL DEFAULT 1,
  `TrangThai` tinyint(1) NOT NULL DEFAULT 1 COMMENT '1: Hiển thị, 0: Ẩn',
  `NgayTao` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MaBanner`),
  KEY `idx_banner_trangthai_thutu` (`TrangThai`, `ThuTuHienThi`),
  KEY `idx_banner_loai_trangthai` (`LoaiBanner`, `TrangThai`, `ThuTuHienThi`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7.2 Bảng Thông Báo Nội Bộ (Admin, Kho, Nhà cung cấp, Shipper)
CREATE TABLE IF NOT EXISTS `thongbao` (
  `MaThongBao` int(11) NOT NULL AUTO_INCREMENT,
  `VaiTroNhan` int(11) NOT NULL COMMENT '1: Admin, 3: Warehouse Staff, 4: Supplier, 5: Shipper',
  `MaNhaCungCap` int(11) DEFAULT NULL COMMENT 'Phạm vi Nhà cung cấp nhận thông báo (nếu VaiTroNhan = 4)',
  `MaNguoiDungNhan` int(11) DEFAULT NULL COMMENT 'Tài khoản cụ thể nhận thông báo (nếu nhắm đích user)',
  `TieuDe` varchar(255) NOT NULL,
  `NoiDung` text DEFAULT NULL,
  `LoaiThongBao` enum('DonHang','KhoVan','DoiTra','DanhGia') NOT NULL,
  `LienKet` varchar(255) DEFAULT NULL,
  `DaDoc` tinyint(1) NOT NULL DEFAULT 0 COMMENT '0: Chưa đọc, 1: Đã đọc',
  `NgayTao` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MaThongBao`),
  KEY `idx_thongbao_vaitro_dadoc` (`VaiTroNhan`, `DaDoc`, `NgayTao`),
  KEY `idx_thongbao_ncc_user` (`MaNhaCungCap`, `MaNguoiDungNhan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 8. DỮ LIỆU KHỞI TẠO VAI TRÒ, NHÀ SẢN XUẤT, NHÀ CUNG CẤP & TÀI KHOẢN KIỂM THỬ
-- ============================================================================

INSERT INTO `vaitro` (`MaVaiTro`, `TenVaiTro`) VALUES
  (1, 'Admin'),
  (2, 'Customer'),
  (3, 'Warehouse Staff'),
  (4, 'Supplier'),
  (5, 'Shipper')
ON DUPLICATE KEY UPDATE `TenVaiTro` = VALUES(`TenVaiTro`);

-- 8.1 Nhà sản xuất (Thương hiệu máy)
INSERT INTO `nhasanxuat` (`MaNhaSanXuat`, `TenNhaSanXuat`, `DiaChi`, `SoDienThoai`, `Email`) VALUES
  (1, 'Samsung Electronics', '129 Samsung-ro, Yeongtong-gu, Suwon-si', '0822225501', 'contact@samsung.com'),
  (2, 'Apple Inc', 'One Apple Park Way, Cupertino, California', '0980899640', 'contactus@apple.com')
ON DUPLICATE KEY UPDATE
  `TenNhaSanXuat` = VALUES(`TenNhaSanXuat`),
  `DiaChi` = VALUES(`DiaChi`),
  `SoDienThoai` = VALUES(`SoDienThoai`),
  `Email` = VALUES(`Email`);

-- 8.2 Nhà cung cấp (Đối tác phân phối thực tế tại Việt Nam)
INSERT INTO `nhacungcap` (`MaNhaCungCap`, `TenNhaCungCap`, `MaSoThue`, `NguoiLienHe`, `SoDienThoai`, `Email`, `DiaChi`, `TrangThai`) VALUES
  (1, 'Công ty CP Thế Giới Số (Digiworld)', '0302861742', 'Nguyễn Minh Tuấn', '02839290059', 'kinhdoanh@digiworld.com.vn', '195-197 Nguyễn Thái Bình, Phường Nguyễn Thái Bình, Quận 1, TP. Hồ Chí Minh', 1),
  (2, 'FPT Synnex Việt Nam', '0101248141', 'Trần Hoàng Nam', '02473006666', 'sales@synnexfpt.com', 'Tòa nhà FPT, Số 10 Phạm Văn Bạch, Quận Cầu Giấy, TP. Hà Nội', 1),
  (3, 'Công ty TNHH Phân phối Công nghệ Viettel', '0106210772', 'Lê Quốc Bảo', '02462660198', 'phanphoi@viettelimex.vn', 'Số 1 Giang Văn Minh, Phường Kim Mã, Quận Ba Đình, TP. Hà Nội', 1)
ON DUPLICATE KEY UPDATE
  `TenNhaCungCap` = VALUES(`TenNhaCungCap`),
  `MaSoThue` = VALUES(`MaSoThue`),
  `NguoiLienHe` = VALUES(`NguoiLienHe`),
  `SoDienThoai` = VALUES(`SoDienThoai`),
  `Email` = VALUES(`Email`),
  `DiaChi` = VALUES(`DiaChi`),
  `TrangThai` = VALUES(`TrangThai`);

-- 8.3 Phân bổ thương hiệu phân phối theo từng Nhà cung cấp (khớp MaNhaSanXuat trong DB)
--   + Digiworld (1): Apple Inc (2)
--   + FPT Synnex Việt Nam (2): Samsung Electronics (1), Apple Inc (2)
--   + Viettel Distribution (3): Samsung Electronics (1)
INSERT IGNORE INTO `nhacungcap_nhasanxuat` (`MaNhaCungCap`, `MaNhaSanXuat`) VALUES
  (1, 2),
  (2, 1),
  (2, 2),
  (3, 1);

-- 8.4 Tài khoản mẫu kiểm thử (mật khẩu đều là: 123456 - bcrypt cost 10)
INSERT IGNORE INTO `nguoidung` (`TaiKhoan`, `MatKhau`, `Email`, `SoDienThoai`, `DiaChi`, `MaVaiTro`, `MaNhaCungCap`) VALUES
  ('supplier', '$2b$10$2r25rQu/XJ0Fi9sPfDvpAuJffflSLYErccv/cFnenUbealVVjAXJO', 'supplier@smartzone.vn', '0901000004', '195-197 Nguyễn Thái Bình, Quận 1, TP. Hồ Chí Minh', 4, 1),
  ('supplier_fpt', '$2b$10$2r25rQu/XJ0Fi9sPfDvpAuJffflSLYErccv/cFnenUbealVVjAXJO', 'supplier.fpt@smartzone.vn', '02473006666', 'Tòa nhà FPT, Số 10 Phạm Văn Bạch, Quận Cầu Giấy, TP. Hà Nội', 4, 2),
  ('supplier_viettel', '$2b$10$2r25rQu/XJ0Fi9sPfDvpAuJffflSLYErccv/cFnenUbealVVjAXJO', 'supplier.viettel@smartzone.vn', '02462660198', 'Số 1 Giang Văn Minh, Quận Ba Đình, TP. Hà Nội', 4, 3),
  ('shipper', '$2b$10$VqSCacXxWj9oHS2PDEuSVeAE/te2IfF5HCyVREQLAsNTB.HPiMG5C', 'shipper@smartzone.vn', '0901000005', 'TP. Hồ Chí Minh', 5, NULL);

-- 8.5 Banner phụ mẫu trang chủ (2 banner xếp dọc bên phải)
INSERT IGNORE INTO `banner` (`MaBanner`, `TieuDe`, `MoTaNgan`, `HinhAnh`, `LienKetDich`, `LoaiBanner`, `ThuTuHienThi`, `TrangThai`) VALUES
  (3, 'Săn Voucher Giảm Giá', 'Nhận ngay voucher ưu đãi cho đơn hàng điện thoại', 'https://res.cloudinary.com/dtos8dxdw/image/upload/v1796101810/banners/ajsonsicpgvm94dz0shd.webp', '/vouchers', 'Phu', 1, 1),
  (4, 'iPhone Chính Hãng Giá Tốt', 'Ưu đãi hấp dẫn cho các dòng iPhone mới nhất', 'https://res.cloudinary.com/dtos8dxdw/image/upload/v1796025792/banners/r90vfuc4fytohhggar34.webp', '/products?search=iPhone', 'Phu', 2, 1);

-- Lưu ý: Toàn bộ cấu trúc nâng cấp (V2, V3) đã được tích hợp trực tiếp vào các lệnh CREATE TABLE ở trên.

SET FOREIGN_KEY_CHECKS = 1;