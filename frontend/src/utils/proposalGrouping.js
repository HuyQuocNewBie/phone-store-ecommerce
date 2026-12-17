/**
 * Gom nhóm danh sách đề xuất sản phẩm mới (`nhacungcap_sanpham_dexuat`) theo phiên bản
 * (cùng Nhà cung cấp, Hãng, Tên sản phẩm, Dung lượng và Trạng thái) để 1 phiên bản
 * gồm nhiều màu sắc hiển thị gọn trong 1 dòng duy nhất ở cả Admin và Nhà cung cấp.
 */
export const groupSupplierProposals = (proposals = []) => {
  if (!Array.isArray(proposals) || proposals.length === 0) return [];

  const groupsMap = new Map();

  for (const item of proposals) {
    if (!item) continue;
    const statusPart = String(item.TrangThai || 'ChoDuyet');
    const rejectKey =
      statusPart === 'TuChoi'
        ? `::${String(item.LyDoTuChoi || '').trim().toLowerCase()}`
        : '';

    const key = [
      item.MaNhaCungCap ?? 'self',
      item.MaNhaSanXuat ?? '',
      String(item.TenSanPham || '').trim().toLowerCase(),
      String(item.DungLuong || '').trim().toLowerCase(),
      statusPart,
    ].join('::') + rejectKey;

    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        groupKey: key,
        items: [],
      });
    }
    groupsMap.get(key).items.push(item);
  }

  const grouped = [];

  for (const { groupKey, items } of groupsMap.values()) {
    const sortedVariants = [...items].sort(
      (a, b) => Number(a.MaDeXuat) - Number(b.MaDeXuat)
    );
    const primary = sortedVariants[0];

    const wholesalePrices = sortedVariants
      .map((v) => Number(v.GiaBaoGiaSi) || 0)
      .filter((p) => p > 0);
    const currentQuotes = sortedVariants
      .map((v) => Number(v.GiaBaoGiaHienTai ?? v.GiaBaoGiaSi) || 0)
      .filter((p) => p > 0);

    const minWholesalePrice =
      wholesalePrices.length > 0 ? Math.min(...wholesalePrices) : 0;
    const maxWholesalePrice =
      wholesalePrices.length > 0 ? Math.max(...wholesalePrices) : 0;
    const minCurrentQuote =
      currentQuotes.length > 0 ? Math.min(...currentQuotes) : 0;
    const maxCurrentQuote =
      currentQuotes.length > 0 ? Math.max(...currentQuotes) : 0;

    const latestItem = [...items].sort(
      (a, b) =>
        new Date(b.NgayTao || 0).getTime() - new Date(a.NgayTao || 0).getTime() ||
        Number(b.MaDeXuat) - Number(a.MaDeXuat)
    )[0];

    const firstWithImage = sortedVariants.find((v) => v.AnhSanPham);
    const firstWithSpec = sortedVariants.find((v) => v.ThongSoTomTat);
    const firstWithGroup = sortedVariants.find((v) => v.NhomSanPham);
    const firstWithSupplierNote = sortedVariants.find((v) => v.GhiChuNCC);
    const firstWithAdminNote = sortedVariants.find((v) => v.GhiChuAdmin);
    const firstWithRetail = sortedVariants.find(
      (v) => Number(v.GiaBanLeDaChot ?? v.GiaBanDuKien) > 0
    );
    const firstWithProduct = sortedVariants.find((v) => v.MaSanPhamDaTao);
    const firstWithVariant = sortedVariants.find((v) => v.MaBienTheDaTao);

    const variantIds = sortedVariants
      .map((v) => Number(v.MaBienTheDaTao))
      .filter((id) => Number.isInteger(id) && id > 0);
    const skuList = sortedVariants
      .map((v) => v.MaSKUDaTao)
      .filter(Boolean);
    const colorNames = sortedVariants
      .map((v) => String(v.MauSac || '').trim())
      .filter(Boolean);

    grouped.push({
      groupKey,
      MaDeXuat: Number(primary.MaDeXuat),
      proposalIds: sortedVariants.map((v) => Number(v.MaDeXuat)),
      MaNhaCungCap: primary.MaNhaCungCap,
      TenNhaCungCap: primary.TenNhaCungCap || null,
      MaNhaSanXuat: primary.MaNhaSanXuat,
      TenNhaSanXuat: primary.TenNhaSanXuat || null,
      TenSanPham: primary.TenSanPham,
      NhomSanPham: firstWithGroup?.NhomSanPham || null,
      DungLuong: primary.DungLuong || null,
      MauSac: colorNames.join(', ') || primary.MauSac || null,
      AnhSanPham: firstWithImage?.AnhSanPham || null,
      ThongSoTomTat: firstWithSpec?.ThongSoTomTat || null,
      GhiChuNCC: firstWithSupplierNote?.GhiChuNCC || null,
      GhiChuAdmin: firstWithAdminNote?.GhiChuAdmin || null,
      TrangThai: primary.TrangThai,
      LyDoTuChoi: primary.LyDoTuChoi || null,
      GiaBaoGiaSi: minWholesalePrice,
      minWholesalePrice,
      maxWholesalePrice,
      GiaBaoGiaHienTai: minCurrentQuote > 0 ? minCurrentQuote : null,
      minCurrentQuote,
      maxCurrentQuote,
      GiaBanDuKien: firstWithRetail?.GiaBanDuKien ?? primary.GiaBanDuKien ?? null,
      GiaBanLeDaChot:
        firstWithRetail?.GiaBanLeDaChot ?? firstWithRetail?.GiaBanDuKien ?? null,
      MaSanPhamDaTao: firstWithProduct?.MaSanPhamDaTao || null,
      MaBienTheDaTao: firstWithVariant?.MaBienTheDaTao || null,
      MaSKUDaTao: skuList[0] || null,
      variantIds,
      skuList,
      NgayTao: latestItem?.NgayTao || primary.NgayTao || null,
      variants: sortedVariants.map((v) => ({
        MaDeXuat: Number(v.MaDeXuat),
        MauSac: v.MauSac || 'Mặc định',
        AnhSanPham: v.AnhSanPham || null,
        GiaBaoGiaSi: Number(v.GiaBaoGiaSi) || 0,
        GiaBaoGiaHienTai:
          v.GiaBaoGiaHienTai !== null && v.GiaBaoGiaHienTai !== undefined
            ? Number(v.GiaBaoGiaHienTai)
            : null,
        MaBienTheDaTao: v.MaBienTheDaTao ? Number(v.MaBienTheDaTao) : null,
        MaSKUDaTao: v.MaSKUDaTao || null,
      })),
    });
  }

  return grouped;
};

export const summarizeGroupedProposals = (groupedProposals = []) => {
  const summary = {
    ALL: groupedProposals.length,
    ChoDuyet: 0,
    DaDuyet: 0,
    TuChoi: 0,
  };
  for (const group of groupedProposals) {
    if (Object.prototype.hasOwnProperty.call(summary, group.TrangThai)) {
      summary[group.TrangThai] += 1;
    }
  }
  return summary;
};

export const matchesProposalGroupSearch = (group, rawQuery = '') => {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return true;

  const baseMatched =
    (group.TenSanPham || '').toLowerCase().includes(q) ||
    (group.NhomSanPham || '').toLowerCase().includes(q) ||
    (group.TenNhaCungCap || '').toLowerCase().includes(q) ||
    (group.TenNhaSanXuat || '').toLowerCase().includes(q) ||
    (group.DungLuong || '').toLowerCase().includes(q) ||
    (group.ThongSoTomTat || '').toLowerCase().includes(q) ||
    (group.GhiChuNCC || '').toLowerCase().includes(q) ||
    (group.GhiChuAdmin || '').toLowerCase().includes(q) ||
    (group.LyDoTuChoi || '').toLowerCase().includes(q);

  if (baseMatched) return true;

  return (group.variants || []).some((v) => {
    const code = `dx-${String(v.MaDeXuat).padStart(4, '0')}`;
    return (
      (v.MauSac || '').toLowerCase().includes(q) ||
      (v.MaSKUDaTao || '').toLowerCase().includes(q) ||
      code.includes(q) ||
      `#${v.MaDeXuat}`.includes(q)
    );
  });
};
