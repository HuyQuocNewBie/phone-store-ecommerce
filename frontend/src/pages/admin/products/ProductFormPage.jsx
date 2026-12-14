import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Layers,
  Image as ImageIcon,
  Upload,
  Link,
  Package,
  FileText,
  Check,
  AlertTriangle,
  RefreshCw,
  X,
  AlertCircle,
  Palette,
  HardDrive,
  FolderGit2,
  Copy
} from 'lucide-react';
import api from '../../../services/api';

const createEmptyVariant = () => ({
  localId: `var_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
  maBienThe: null,
  maSKU: '',
  mauSac: '',
  anhBienThe: '',
  imageFile: null,
  imagePreview: '',
  showUrlInput: false,
  giaNhapGanNhat: 0,
  tonKho: 0,
  trangThai: 'DangBan'
});

const formatVND = (amount) => {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND'
  }).format(Number(amount) || 0);
};

/**
 * ProductFormPage
 * Trang Thêm mới / Chỉnh sửa Sản phẩm bên Admin theo mô hình
 * gom nhóm phiên bản dung lượng (NhomSanPham + DungLuong + Gia) và danh sách biến thể màu sắc kèm ảnh (AnhBienThe).
 */
const ProductFormPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  // ─── Loading & Error State ──────────────────────────────────────────────────
  const [loading, setLoading] = useState(isEditMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  // ─── Form Fields State ──────────────────────────────────────────────────────
  const [tenSanPham, setTenSanPham] = useState('');
  const [nhomSanPham, setNhomSanPham] = useState('');
  const [dungLuong, setDungLuong] = useState('');
  const [gia, setGia] = useState('');
  const [trangThai, setTrangThai] = useState('DangBan');
  const [moTa, setMoTa] = useState('');
  const [maLoaiSanPham, setMaLoaiSanPham] = useState('');
  const [maNhaSanXuat, setMaNhaSanXuat] = useState('');

  // Ảnh đại diện sản phẩm
  const [imageMode, setImageMode] = useState('file'); // 'file' | 'url'
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [initialImage, setInitialImage] = useState('');
  const [imageLoadError, setImageLoadError] = useState(false);

  // ─── Existing Product Group Suggestions & All Products ──────────────────────
  const [existingGroups, setExistingGroups] = useState([]);
  const [allProducts, setAllProducts] = useState([]);
  const [showGroupDropdown, setShowGroupDropdown] = useState(false);
  const groupBoxRef = useRef(null);

  // ─── Color Variants State ───────────────────────────────────────────────────
  const [variants, setVariants] = useState(() => [createEmptyVariant()]);
  const [variantErrors, setVariantErrors] = useState({});

  // ─── Categories & Manufacturers for Select Dropdowns ────────────────────────
  const [categories, setCategories] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);

  // ─── Dynamic Specs Groups State ─────────────────────────────────────────────
  const [specGroups, setSpecGroups] = useState([]);

  // ─── Form Validation & Dirty State ──────────────────────────────────────────
  const [errors, setErrors] = useState({});
  const [isDirty, setIsDirty] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const initialLoadDone = useRef(false);

  const markDirty = () => {
    if (initialLoadDone.current) {
      setIsDirty(true);
    }
  };

  // Khóa cuộn nền & đóng modal xác nhận rời trang khi bấm Escape
  useEffect(() => {
    if (!showExitConfirm) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowExitConfirm(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showExitConfirm]);

  // Đóng dropdown gợi ý nhóm khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (groupBoxRef.current && !groupBoxRef.current.contains(e.target)) {
        setShowGroupDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredGroupSuggestions = useMemo(() => {
    const q = nhomSanPham.trim().toLowerCase();
    if (!q) return existingGroups;
    return existingGroups.filter((g) => g.toLowerCase().includes(q));
  }, [existingGroups, nhomSanPham]);

  // ─── Tìm phiên bản cùng nhóm (NhomSanPham) để sao chép MauSac & AnhBienThe ──
  const siblingGroupData = useMemo(() => {
    const normalizedGroup = nhomSanPham.trim().toLowerCase();
    if (!normalizedGroup) return null;

    const sameGroupProducts = allProducts.filter(
      (p) => String(p.NhomSanPham || '').trim().toLowerCase() === normalizedGroup
    );
    if (sameGroupProducts.length === 0) return null;

    // Ưu tiên lấy sản phẩm anh em khác với sản phẩm đang sửa (nếu ở Edit Mode)
    const otherSiblings = isEditMode
      ? sameGroupProducts.filter((p) => Number(p.MaSanPham) !== Number(id))
      : sameGroupProducts;

    const candidateProducts = otherSiblings.length > 0 ? otherSiblings : sameGroupProducts;

    const scoreProduct = (p) => {
      const vars = Array.isArray(p.variants) ? p.variants : [];
      const activeVars = vars.filter((v) => (v.TrangThai || v.trangThai) !== 'NgungBan');
      const list = activeVars.length > 0 ? activeVars : vars;
      const withImgCount = list.filter((v) => Boolean(v.AnhBienThe || v.anhBienThe)).length;
      return list.length * 10 + withImgCount;
    };

    const sortedCandidates = [...candidateProducts].sort(
      (a, b) => scoreProduct(b) - scoreProduct(a)
    );

    const colorMap = new Map();
    const sourceProduct = sortedCandidates[0] || null;

    for (const prod of sortedCandidates) {
      const rawVars = Array.isArray(prod.variants) ? prod.variants : [];
      const activeVars = rawVars.filter((v) => (v.TrangThai || v.trangThai) !== 'NgungBan');
      const list = activeVars.length > 0 ? activeVars : rawVars;

      for (const v of list) {
        const mauSac = String(v.MauSac ?? v.mauSac ?? '').trim();
        if (!mauSac) continue;
        const anhBienThe = String(v.AnhBienThe ?? v.anhBienThe ?? '').trim();
        const key = mauSac.toLowerCase();

        if (!colorMap.has(key)) {
          colorMap.set(key, {
            mauSac,
            anhBienThe
          });
        } else if (!colorMap.get(key).anhBienThe && anhBienThe) {
          colorMap.set(key, {
            ...colorMap.get(key),
            anhBienThe
          });
        }
      }
    }

    const copiedColors = Array.from(colorMap.values());
    if (copiedColors.length === 0) return null;

    return {
      groupName: sourceProduct?.NhomSanPham || nhomSanPham.trim(),
      sourceProduct,
      colors: copiedColors
    };
  }, [allProducts, nhomSanPham, isEditMode, id]);

  const handleCopyFromSiblingGroup = () => {
    if (!siblingGroupData || siblingGroupData.colors.length === 0) return;

    const clonedVariants = siblingGroupData.colors.map((item, idx) => ({
      localId: `var_copy_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 7)}`,
      maBienThe: null,
      maSKU: '',
      mauSac: item.mauSac,
      anhBienThe: item.anhBienThe || '',
      imageFile: null,
      imagePreview: item.anhBienThe || '',
      showUrlInput: false,
      giaNhapGanNhat: 0,
      tonKho: 0,
      trangThai: 'DangBan'
    }));

    setVariants(clonedVariants);
    setVariantErrors({});
    setErrors((prev) => ({ ...prev, variants: null }));
    markDirty();

    const sourceLabel = siblingGroupData.sourceProduct?.TenSanPham
      ? `"${siblingGroupData.sourceProduct.TenSanPham}"`
      : `nhóm "${siblingGroupData.groupName}"`;
    toast.success(
      `Đã sao chép ${clonedVariants.length} màu sắc & ảnh từ ${sourceLabel} (Tồn kho = 0)!`,
      { id: 'copy-sibling-variants-toast' }
    );
  };

  // ─── Tổng hợp chỉ số tồn kho & cảnh báo giá nhập ────────────────────────────
  const variantSummary = useMemo(() => {
    const totalStock = variants.reduce((sum, v) => sum + (Number(v.tonKho) || 0), 0);
    const giaNum = Number(gia);
    const maxImportPrice = variants.reduce(
      (max, v) => Math.max(max, Number(v.giaNhapGanNhat) || 0),
      0
    );
    const isPriceBelowImport =
      Number.isFinite(giaNum) && giaNum > 0 && maxImportPrice > 0 && giaNum <= maxImportPrice;

    return { totalStock, maxImportPrice, isPriceBelowImport };
  }, [variants, gia]);

  // ─── Fetch Categories, Manufacturers & Existing Product Groups ──────────────
  useEffect(() => {
    const fetchDropdownData = async () => {
      try {
        const [catRes, mfRes, groupRes, prodRes] = await Promise.all([
          api.get('/admin/categories'),
          api.get('/admin/manufacturers'),
          api.get('/admin/products/groups').catch(() => ({ data: { success: false, data: [] } })),
          api.get('/admin/products').catch(() => ({ data: { success: false, data: [] } }))
        ]);
        if (catRes.data?.success) setCategories(catRes.data.data || []);
        if (mfRes.data?.success) setManufacturers(mfRes.data.data || []);

        const productList = prodRes.data?.success ? prodRes.data.data || [] : [];
        setAllProducts(productList);

        const groupsFromApi = groupRes.data?.success ? groupRes.data.data || [] : [];
        const groupsFromProducts = productList
          .map((p) => (p.NhomSanPham ? String(p.NhomSanPham).trim() : ''))
          .filter(Boolean);
        setExistingGroups([...new Set([...groupsFromApi, ...groupsFromProducts])]);
      } catch (err) {
        console.error('Lỗi khi tải danh sách loại SP / nhà sản xuất / nhóm SP:', err);
      }
    };
    fetchDropdownData();
  }, []);

  // ─── Unsaved Changes Guard: window beforeunload listener ────────────────────
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty && !isSubmitting) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, isSubmitting]);

  // ─── Helper: Un-flatten mảng thông số từ backend (Edit Mode) ───────────────
  const groupSpecsByNhom = (flatSpecsArray) => {
    if (!flatSpecsArray || !Array.isArray(flatSpecsArray) || flatSpecsArray.length === 0) {
      return [
        {
          id: `group_${Date.now()}_1`,
          name: 'Màn hình',
          items: [
            { id: `item_${Date.now()}_1`, name: 'Kích thước', value: '' },
            { id: `item_${Date.now()}_2`, name: 'Công nghệ màn hình', value: '' }
          ]
        }
      ];
    }

    const groupMap = {};
    flatSpecsArray.forEach((spec, idx) => {
      const groupName = spec.NhomThongSo || 'Thông số chung';
      if (!groupMap[groupName]) {
        groupMap[groupName] = {
          id: `group_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 7)}`,
          name: groupName,
          items: []
        };
      }
      groupMap[groupName].items.push({
        id: `item_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 7)}`,
        name: spec.TenThongSo || '',
        value: spec.GiaTri || ''
      });
    });

    return Object.values(groupMap);
  };

  // ─── Fetch chi tiết sản phẩm nếu ở Edit Mode ──────────────────────────────
  useEffect(() => {
    const fetchProductDetail = async () => {
      if (!isEditMode) {
        setVariants([createEmptyVariant()]);
        setSpecGroups([
          {
            id: `group_${Date.now()}_1`,
            name: 'Màn hình',
            items: [
              { id: `item_${Date.now()}_1`, name: 'Kích thước', value: '' },
              { id: `item_${Date.now()}_2`, name: 'Độ phân giải', value: '' }
            ]
          },
          {
            id: `group_${Date.now()}_2`,
            name: 'Hiệu năng',
            items: [
              { id: `item_${Date.now()}_3`, name: 'Chipset', value: '' },
              { id: `item_${Date.now()}_4`, name: 'RAM', value: '' },
              { id: `item_${Date.now()}_5`, name: 'Bộ nhớ trong', value: '' }
            ]
          }
        ]);
        setTimeout(() => {
          initialLoadDone.current = true;
        }, 100);
        return;
      }

      try {
        setLoading(true);
        setSubmitError(null);
        const res = await api.get(`/admin/products/${id}`);

        if (res.data?.success && res.data.data) {
          const product = res.data.data;
          setTenSanPham(product.TenSanPham || '');
          setNhomSanPham(product.NhomSanPham || '');
          setMoTa(product.MoTa || '');
          setTrangThai(product.TrangThai === 'NgungBan' ? 'NgungBan' : 'DangBan');
          setMaLoaiSanPham(product.MaLoaiSanPham ? String(product.MaLoaiSanPham) : '');
          setMaNhaSanXuat(product.MaNhaSanXuat ? String(product.MaNhaSanXuat) : '');

          const existingImg = product.Anh || '';
          setInitialImage(existingImg);
          setImagePreview(existingImg);
          setImageUrlInput(existingImg);
          setImageMode(
            existingImg.startsWith('data:') ||
              existingImg.startsWith('blob:') ||
              !existingImg.startsWith('http')
              ? 'file'
              : 'url'
          );

          // Load danh sách biến thể màu sắc
          const rawVariants = Array.isArray(product.variants) ? product.variants : [];
          const activeVariants = rawVariants.filter((v) => (v.TrangThai || v.trangThai) !== 'NgungBan');
          const displayVariants = activeVariants.length > 0 ? activeVariants : rawVariants;

          // Xác định dung lượng phiên bản & giá bán chung
          const firstVariantCap =
            displayVariants.find((v) => v.DungLuong || v.dungLuong)?.DungLuong ||
            displayVariants.find((v) => v.DungLuong || v.dungLuong)?.dungLuong ||
            '';
          setDungLuong(product.DungLuong || firstVariantCap || '');

          const firstVariantPrice = displayVariants.find((v) => Number(v.GiaBan ?? v.giaBan) > 0);
          const resolvedPrice =
            Number(product.Gia) > 0
              ? Number(product.Gia)
              : firstVariantPrice
              ? Number(firstVariantPrice.GiaBan ?? firstVariantPrice.giaBan)
              : '';
          setGia(resolvedPrice !== '' ? String(resolvedPrice) : '');

          if (displayVariants.length > 0) {
            setVariants(
              displayVariants.map((v, idx) => {
                const variantImg = v.AnhBienThe ?? v.anhBienThe ?? '';
                return {
                  localId: `var_${v.MaBienThe ?? idx}_${Math.random().toString(36).substring(2, 6)}`,
                  maBienThe: v.MaBienThe ?? v.maBienThe ?? null,
                  maSKU: v.MaSKU ?? v.maSKU ?? '',
                  mauSac: v.MauSac ?? v.mauSac ?? '',
                  anhBienThe: variantImg,
                  imageFile: null,
                  imagePreview: variantImg,
                  showUrlInput: false,
                  giaNhapGanNhat: Number(v.GiaNhapGanNhat ?? v.giaNhapGanNhat) || 0,
                  tonKho: Number(v.TonKho ?? v.tonKho) || 0,
                  trangThai: v.TrangThai ?? v.trangThai ?? 'DangBan'
                };
              })
            );
          } else {
            setVariants([
              {
                ...createEmptyVariant(),
                mauSac: product.MauSac ? String(product.MauSac).split(',')[0].trim() : '',
                tonKho: Number(product.TonKho) || 0
              }
            ]);
          }

          const parsedGroups = groupSpecsByNhom(product.thongsokythuat);
          setSpecGroups(parsedGroups);
        } else {
          setSubmitError('Không tìm thấy thông tin sản phẩm.');
        }
      } catch (err) {
        console.error('Lỗi khi lấy thông tin chi tiết sản phẩm:', err);
        setSubmitError(err.response?.data?.message || 'Không thể tải thông tin sản phẩm.');
      } finally {
        setLoading(false);
        setTimeout(() => {
          initialLoadDone.current = true;
        }, 100);
      }
    };

    fetchProductDetail();
  }, [id, isEditMode]);

  // ─── Color Variants Operations ─────────────────────────────────────────────
  const handleAddVariant = () => {
    setVariants((prev) => [...prev, createEmptyVariant()]);
    setErrors((prev) => ({ ...prev, variants: null }));
    markDirty();
  };

  const handleRemoveVariant = (localId) => {
    const target = variants.find((v) => v.localId === localId);
    if (!target) return;

    if (variants.length <= 1) {
      toast.error('Phiên bản sản phẩm phải có ít nhất 1 màu sắc.');
      return;
    }

    if (Number(target.tonKho) > 0) {
      toast.error(`Không thể xóa màu sắc đang còn tồn kho (${target.tonKho}).`);
      return;
    }

    setVariants((prev) => prev.filter((v) => v.localId !== localId));
    setVariantErrors((prev) => {
      const next = { ...prev };
      delete next[localId];
      return next;
    });
    markDirty();
  };

  const handleVariantChange = (localId, field, value) => {
    setVariants((prev) =>
      prev.map((v) => (v.localId === localId ? { ...v, [field]: value } : v))
    );
    setVariantErrors((prev) => {
      if (!prev[localId]) return prev;
      const nextRow = { ...prev[localId] };
      delete nextRow[field];
      const next = { ...prev };
      if (Object.keys(nextRow).length === 0) {
        delete next[localId];
      } else {
        next[localId] = nextRow;
      }
      return next;
    });
    setErrors((prev) => ({ ...prev, variants: null }));
    markDirty();
  };

  const handleVariantFileChange = (localId, e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Chỉ chấp nhận định dạng ảnh: .png, .jpg, .jpeg, .webp');
      e.target.value = '';
      return;
    }

    const maxSizeBytes = 5 * 1024 * 1024; // 5MB
    if (file.size > maxSizeBytes) {
      const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
      toast.error(`File ảnh quá lớn (${fileSizeMB}MB). Dung lượng tối đa là 5MB.`);
      e.target.value = '';
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setVariants((prev) =>
      prev.map((v) =>
        v.localId === localId
          ? {
              ...v,
              imageFile: file,
              imagePreview: previewUrl,
              anhBienThe: '',
              showUrlInput: false
            }
          : v
      )
    );
    markDirty();
  };

  const handleVariantUrlChange = (localId, url) => {
    setVariants((prev) =>
      prev.map((v) =>
        v.localId === localId
          ? {
              ...v,
              imageFile: null,
              anhBienThe: url,
              imagePreview: url
            }
          : v
      )
    );
    markDirty();
  };

  const handleClearVariantImage = (localId) => {
    setVariants((prev) =>
      prev.map((v) =>
        v.localId === localId
          ? {
              ...v,
              imageFile: null,
              anhBienThe: '',
              imagePreview: ''
            }
          : v
      )
    );
    markDirty();
  };

  const handleToggleVariantUrlInput = (localId) => {
    setVariants((prev) =>
      prev.map((v) =>
        v.localId === localId ? { ...v, showUrlInput: !v.showUrlInput } : v
      )
    );
  };

  // ─── Main Product Image Handling & Tab Switch ──────────────────────────────
  const handleTabSwitch = (mode) => {
    setImageMode(mode);
    setImageLoadError(false);
    setErrors((prev) => ({ ...prev, anh: null }));

    if (mode === 'file') {
      setImageUrlInput('');
      if (imageFile) {
        setImagePreview(URL.createObjectURL(imageFile));
      } else {
        setImagePreview('');
      }
    } else {
      setImageFile(null);
      if (imageUrlInput.trim()) {
        setImagePreview(imageUrlInput.trim());
      } else if (
        initialImage &&
        (initialImage.startsWith('http') || initialImage.startsWith('data:'))
      ) {
        setImageUrlInput(initialImage);
        setImagePreview(initialImage);
      } else {
        setImagePreview('');
      }
    }
    markDirty();
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setErrors((prev) => ({
        ...prev,
        anh: 'Chỉ chấp nhận định dạng ảnh: .png, .jpg, .jpeg, .webp'
      }));
      e.target.value = '';
      return;
    }

    const maxSizeBytes = 5 * 1024 * 1024; // 5MB
    if (file.size > maxSizeBytes) {
      const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
      setErrors((prev) => ({
        ...prev,
        anh: `File ảnh quá lớn (${fileSizeMB}MB). Dung lượng tối đa cho phép là 5MB`
      }));
      e.target.value = '';
      return;
    }

    setImageFile(file);
    const previewUrl = URL.createObjectURL(file);
    setImagePreview(previewUrl);
    setImageLoadError(false);
    setErrors((prev) => ({ ...prev, anh: null }));
    markDirty();
  };

  const handleUrlInputChange = (e) => {
    const url = e.target.value;
    setImageUrlInput(url);
    setImagePreview(url);
    setImageLoadError(false);
    setErrors((prev) => ({ ...prev, anh: null }));
    markDirty();
  };

  const handleClearImage = () => {
    setImageFile(null);
    setImagePreview('');
    setImageUrlInput('');
    setInitialImage('');
    setImageLoadError(false);
    setErrors((prev) => ({ ...prev, anh: null }));
    markDirty();
  };

  // ─── Dynamic Specs Operations ──────────────────────────────────────────────
  const handleAddGroup = () => {
    const newGroup = {
      id: `group_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: '',
      items: [
        {
          id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          name: '',
          value: ''
        }
      ]
    };
    setSpecGroups((prev) => [...prev, newGroup]);
    markDirty();
  };

  const handleRemoveGroup = (groupId) => {
    setSpecGroups((prev) => prev.filter((g) => g.id !== groupId));
    markDirty();
  };

  const handleGroupChange = (groupId, newName) => {
    setSpecGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, name: newName } : g))
    );
    markDirty();
  };

  const handleAddItem = (groupId) => {
    const newItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: '',
      value: ''
    };
    setSpecGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, items: [...g.items, newItem] } : g))
    );
    markDirty();
  };

  const handleRemoveItem = (groupId, itemId) => {
    setSpecGroups((prev) =>
      prev.map((g) => {
        if (g.id === groupId) {
          return { ...g, items: g.items.filter((item) => item.id !== itemId) };
        }
        return g;
      })
    );
    markDirty();
  };

  const handleItemChange = (groupId, itemId, field, val) => {
    setSpecGroups((prev) =>
      prev.map((g) => {
        if (g.id === groupId) {
          return {
            ...g,
            items: g.items.map((item) =>
              item.id === itemId ? { ...item, [field]: val } : item
            )
          };
        }
        return g;
      })
    );
    markDirty();
  };

  // ─── Navigation Guard Handler ──────────────────────────────────────────────
  const handleBackNavigation = () => {
    if (isDirty && !isSubmitting) {
      setShowExitConfirm(true);
    } else {
      navigate('/admin/products');
    }
  };

  // ─── Form Validation & Submit ──────────────────────────────────────────────
  const validateForm = () => {
    const newErrors = {};
    const newVariantErrors = {};

    if (!tenSanPham.trim()) {
      newErrors.tenSanPham = 'Tên sản phẩm không được để trống';
    }

    const giaNum = Number(gia);
    if (!gia || !Number.isFinite(giaNum) || giaNum <= 0) {
      newErrors.gia = 'Giá bán phiên bản phải là số lớn hơn 0';
    }

    // Validate danh sách màu sắc
    if (!Array.isArray(variants) || variants.length === 0) {
      newErrors.variants = 'Vui lòng thêm ít nhất 1 màu sắc cho phiên bản này';
    } else {
      const colorMap = new Map();
      variants.forEach((v) => {
        const rowErr = {};
        const mauSac = String(v.mauSac || '').trim();

        if (!mauSac) {
          rowErr.mauSac = 'Vui lòng nhập tên màu sắc';
        } else {
          const key = mauSac.toLowerCase();
          if (colorMap.has(key)) {
            rowErr.mauSac = 'Tên màu sắc bị trùng lặp trong cùng phiên bản';
          } else {
            colorMap.set(key, v.localId);
          }
        }

        if (Object.keys(rowErr).length > 0) {
          newVariantErrors[v.localId] = rowErr;
        }
      });

      if (Object.keys(newVariantErrors).length > 0) {
        newErrors.variants = 'Vui lòng kiểm tra lại thông tin các màu sắc bên dưới';
      }
    }

    // Validate ảnh đại diện sản phẩm
    if (imageMode === 'file') {
      if (!imageFile && !imagePreview) {
        newErrors.anh = 'Vui lòng chọn file ảnh hoặc nhập URL ảnh';
      }
    } else if (imageMode === 'url') {
      if (!imageUrlInput.trim() && !imagePreview) {
        newErrors.anh = 'Vui lòng chọn file ảnh hoặc nhập URL ảnh';
      } else if (imageLoadError) {
        newErrors.anh = 'Đường dẫn ảnh không hợp lệ hoặc không tải được';
      }
    }

    setErrors(newErrors);
    setVariantErrors(newVariantErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      setIsSubmitting(true);
      setSubmitError(null);

      // Dynamic Specs Filtering
      const flatSpecs = specGroups.flatMap((group) => {
        const gName = group.name.trim() || 'Thông số chung';
        return group.items
          .filter((item) => item.name.trim() !== '' || item.value.trim() !== '')
          .map((item) => ({
            NhomThongSo: gName,
            TenThongSo: item.name.trim(),
            GiaTri: item.value.trim()
          }));
      });

      const versionPrice = Number(gia);
      const versionCapacity = dungLuong.trim() || null;

      // Chuẩn hóa danh sách màu sắc gửi lên backend (tất cả dùng chung GiaBan = sanpham.Gia)
      const variantsPayload = variants.map((v) => ({
        maBienThe: v.maBienThe || null,
        mauSac: String(v.mauSac || '').trim(),
        dungLuong: versionCapacity,
        giaBan: versionPrice,
        anhBienThe: v.imageFile ? null : String(v.anhBienThe || '').trim() || null
      }));

      // Đóng gói FormData (gồm ảnh đại diện + các file ảnh màu sắc theo index)
      const formData = new FormData();
      formData.append('TenSanPham', tenSanPham.trim());
      formData.append('NhomSanPham', nhomSanPham.trim());
      formData.append('DungLuong', dungLuong.trim());
      formData.append('Gia', String(versionPrice));
      formData.append('TrangThai', trangThai);
      formData.append('MoTa', moTa);
      if (maLoaiSanPham) formData.append('MaLoaiSanPham', maLoaiSanPham);
      if (maNhaSanXuat) formData.append('MaNhaSanXuat', maNhaSanXuat);
      formData.append('variants', JSON.stringify(variantsPayload));

      if (imageFile) {
        formData.append('Anh', imageFile);
      } else if (imageMode === 'url' && imageUrlInput.trim()) {
        formData.append('Anh', imageUrlInput.trim());
      } else if (initialImage) {
        formData.append('Anh', initialImage);
      }

      // Đính kèm file ảnh màu biến thể nếu người dùng chọn tải từ máy
      variants.forEach((v, idx) => {
        if (v.imageFile) {
          formData.append(`variantImage_${idx}`, v.imageFile);
        }
      });

      formData.append('thongsokythuat', JSON.stringify(flatSpecs));

      let res;
      if (isEditMode) {
        res = await api.put(`/admin/products/${id}`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      } else {
        res = await api.post('/admin/products', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }

      if (!res.data?.success) {
        throw new Error(res.data?.message || 'Có lỗi xảy ra khi lưu sản phẩm.');
      }

      const successMsg = isEditMode
        ? `Cập nhật sản phẩm "${tenSanPham.trim()}" thành công!`
        : `Thêm sản phẩm mới "${tenSanPham.trim()}" thành công!`;
      toast.success(successMsg, { id: 'product-save-toast', duration: 3000 });

      setIsDirty(false);
      navigate('/admin/products');
    } catch (err) {
      console.error('Lỗi khi lưu sản phẩm:', err);
      const msg = err.response?.data?.message || err.message || 'Có lỗi xảy ra khi lưu sản phẩm.';
      setSubmitError(msg);
      toast.error(msg, { id: 'product-save-toast' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto flex flex-col items-center justify-center py-24 text-ink-muted space-y-4">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-600" aria-hidden="true" />
        <p className="text-sm font-medium">Đang tải thông tin sản phẩm...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">

      {/* ── Top Navigation Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-card border border-line p-5 rounded-2xl">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={handleBackNavigation}
            className="px-3 py-2 rounded-xl bg-surface-card hover:bg-surface-subtle text-ink-secondary hover:text-ink border border-line transition-colors flex items-center gap-2 text-xs font-semibold shrink-0 cursor-pointer"
            title="Quay lại danh sách"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Quay lại danh sách</span>
          </button>

          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
              {isEditMode ? (
                <>
                  <FileText className="w-5 h-5 text-brand-600 shrink-0" aria-hidden="true" />
                  <span className="truncate">Chỉnh sửa sản phẩm</span>
                </>
              ) : (
                <>
                  <Plus className="w-5 h-5 text-brand-600 shrink-0" aria-hidden="true" />
                  <span className="truncate">Thêm sản phẩm mới</span>
                </>
              )}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {isEditMode
                ? 'Cập nhật phiên bản dung lượng, mã nhóm dòng sản phẩm, danh sách màu sắc và thông số kỹ thuật'
                : 'Tạo phiên bản dung lượng mới với giá bán chung, ảnh từng màu sắc và thông số kỹ thuật riêng'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleBackNavigation}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            Hủy bỏ
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-4 py-2 bg-brand-700 hover:bg-brand-800 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Đang xử lý...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{isEditMode ? 'Cập nhật sản phẩm' : 'Lưu sản phẩm'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── Submit Error Alert ── */}
      {submitError && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text">
          <AlertCircle className="w-5 h-5 text-status-danger shrink-0" aria-hidden="true" />
          <p className="text-sm font-medium">{submitError}</p>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="ml-auto p-1 rounded-lg text-status-danger-text/70 hover:text-status-danger-text hover:bg-status-danger-border/30 cursor-pointer"
            aria-label="Đóng thông báo lỗi"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ── Main Form ── */}
      <form onSubmit={handleSubmit} className="space-y-6">

        {/* ── ROW 1: Thông tin phiên bản (7 cols) & Ảnh đại diện (5 cols) ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

          {/* Block 1: Thông tin cơ bản & Phiên bản dung lượng */}
          <div className="lg:col-span-7 bg-surface-card border border-line rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2 border-b border-line pb-3">
              <Package className="w-4 h-4 text-brand-600" aria-hidden="true" />
              <span>Thông tin phiên bản sản phẩm</span>
            </h2>

            {/* Tên sản phẩm */}
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Tên sản phẩm <span className="text-status-danger">*</span>
              </label>
              <input
                type="text"
                value={tenSanPham}
                onChange={(e) => {
                  setTenSanPham(e.target.value);
                  setErrors((prev) => ({ ...prev, tenSanPham: null }));
                  markDirty();
                }}
                placeholder="iPhone 16 Pro Max 256GB"
                className={`w-full px-3.5 py-2.5 bg-surface-card border ${
                  errors.tenSanPham
                    ? 'border-status-danger focus:ring-status-danger/20'
                    : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                } rounded-xl text-ink text-sm placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors`}
              />
              {errors.tenSanPham && (
                <p className="mt-1 text-xs text-status-danger-text font-medium">{errors.tenSanPham}</p>
              )}
            </div>

            {/* Mã nhóm dòng sản phẩm (NhomSanPham) & Dung lượng phiên bản (DungLuong) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div ref={groupBoxRef} className="relative">
                <label className="text-xs font-semibold text-ink-secondary mb-1.5 flex items-center gap-1.5">
                  <FolderGit2 className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />
                  <span>Mã nhóm dòng sản phẩm</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={nhomSanPham}
                    onFocus={() => setShowGroupDropdown(true)}
                    onChange={(e) => {
                      setNhomSanPham(e.target.value);
                      setShowGroupDropdown(true);
                      markDirty();
                    }}
                    placeholder="IPHONE-16-PRO-MAX"
                    className="w-full px-3.5 py-2.5 pr-8 bg-surface-card border border-line focus:border-brand-600 focus:ring-brand-600/15 rounded-xl text-ink text-sm placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors"
                  />
                  {nhomSanPham && (
                    <button
                      type="button"
                      onClick={() => {
                        setNhomSanPham('');
                        markDirty();
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink cursor-pointer"
                      title="Xóa mã nhóm"
                      aria-label="Xóa mã nhóm"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {showGroupDropdown && filteredGroupSuggestions.length > 0 && (
                  <div className="absolute z-20 mt-1.5 w-full max-h-48 overflow-y-auto bg-surface-card border border-line rounded-xl shadow-popover py-1">
                    <div className="px-3 py-1 text-[11px] font-semibold text-ink-subtle">
                      Nhóm đang có sẵn
                    </div>
                    {filteredGroupSuggestions.map((groupCode) => (
                      <button
                        key={groupCode}
                        type="button"
                        onClick={() => {
                          setNhomSanPham(groupCode);
                          setShowGroupDropdown(false);
                          markDirty();
                        }}
                        className={`w-full text-left px-3 py-2 text-xs font-medium hover:bg-brand-50 hover:text-brand-700 transition-colors cursor-pointer flex items-center justify-between ${
                          nhomSanPham === groupCode
                            ? 'bg-brand-50 text-brand-700 font-semibold'
                            : 'text-ink-secondary'
                        }`}
                      >
                        <span>{groupCode}</span>
                        {nhomSanPham === groupCode && <Check className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                )}
                <p className="mt-1 text-xs text-ink-subtle">
                  Dùng chung mã nhóm để liên kết các bản 256GB, 512GB, 1TB cùng dòng máy
                </p>

                {siblingGroupData && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={handleCopyFromSiblingGroup}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 text-xs font-semibold transition-colors cursor-pointer"
                      title={`Kế thừa ${siblingGroupData.colors.length} màu sắc & ảnh từ ${
                        siblingGroupData.sourceProduct?.TenSanPham || siblingGroupData.groupName
                      }`}
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0 text-brand-600" aria-hidden="true" />
                      <span>Sao chép màu sắc &amp; ảnh từ phiên bản cùng nhóm</span>
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs font-semibold text-ink-secondary mb-1.5 flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />
                  <span>Dung lượng phiên bản</span>
                </label>
                <input
                  type="text"
                  value={dungLuong}
                  onChange={(e) => {
                    setDungLuong(e.target.value);
                    markDirty();
                  }}
                  placeholder="256GB"
                  className="w-full px-3.5 py-2.5 bg-surface-card border border-line focus:border-brand-600 focus:ring-brand-600/15 rounded-xl text-ink text-sm placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors"
                />
                <p className="mt-1 text-xs text-ink-subtle">
                  Áp dụng cho tất cả màu sắc thuộc phiên bản này
                </p>
              </div>
            </div>

            {/* Giá bán phiên bản (VNĐ) & Trạng thái kinh doanh */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Giá bán phiên bản (VNĐ) <span className="text-status-danger">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    value={gia}
                    onChange={(e) => {
                      setGia(e.target.value);
                      setErrors((prev) => ({ ...prev, gia: null }));
                      markDirty();
                    }}
                    placeholder="29990000"
                    min="0"
                    step="1000"
                    className={`w-full px-3.5 py-2.5 pr-10 bg-surface-card border ${
                      errors.gia
                        ? 'border-status-danger focus:ring-status-danger/20'
                        : variantSummary.isPriceBelowImport
                        ? 'border-accent-600 focus:border-accent-600 focus:ring-accent-600/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    } rounded-xl text-ink text-sm font-semibold tabular-nums placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors`}
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-subtle pointer-events-none">
                    ₫
                  </span>
                </div>
                {errors.gia && (
                  <p className="mt-1 text-xs text-status-danger-text font-medium">{errors.gia}</p>
                )}
                {!errors.gia && Number(gia) > 0 && (
                  <p className="mt-1 text-xs font-medium text-brand-700 tabular-nums">
                    {formatVND(gia)} — áp dụng chung cho mọi màu sắc
                  </p>
                )}
                {variantSummary.isPriceBelowImport && (
                  <p className="mt-1 flex items-center gap-1 text-xs font-medium text-accent-700 tabular-nums">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-accent-600" aria-hidden="true" />
                    <span>
                      Giá bán thấp hơn hoặc bằng giá nhập gần nhất ({formatVND(variantSummary.maxImportPrice)})
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Trạng thái kinh doanh
                </label>
                <select
                  value={trangThai}
                  onChange={(e) => {
                    setTrangThai(e.target.value);
                    markDirty();
                  }}
                  className="w-full px-3.5 py-2.5 bg-surface-card border border-line focus:border-brand-600 focus:ring-brand-600/15 rounded-xl text-ink text-sm focus:outline-none focus:ring-2 transition-colors cursor-pointer"
                >
                  <option value="DangBan">Đang bán</option>
                  <option value="NgungBan">Ngừng bán</option>
                </select>
                <p className="mt-1 text-xs text-ink-subtle tabular-nums">
                  Tổng tồn kho hiện tại: <strong className="text-ink-secondary">{variantSummary.totalStock}</strong> ({variants.length} màu sắc)
                </p>
              </div>
            </div>

            {/* Loại sản phẩm & Nhà sản xuất (2 cols) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Loại sản phẩm
                </label>
                <select
                  value={maLoaiSanPham}
                  onChange={(e) => {
                    setMaLoaiSanPham(e.target.value);
                    markDirty();
                  }}
                  className="w-full px-3.5 py-2.5 bg-surface-card border border-line focus:border-brand-600 focus:ring-brand-600/15 rounded-xl text-ink text-sm focus:outline-none focus:ring-2 transition-colors cursor-pointer"
                >
                  <option value="">-- Chọn loại sản phẩm --</option>
                  {categories.map((cat) => (
                    <option key={cat.MaLoaiSanPham} value={String(cat.MaLoaiSanPham)}>
                      {cat.TenLoaiSanPham}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Nhà sản xuất
                </label>
                <select
                  value={maNhaSanXuat}
                  onChange={(e) => {
                    setMaNhaSanXuat(e.target.value);
                    markDirty();
                  }}
                  className="w-full px-3.5 py-2.5 bg-surface-card border border-line focus:border-brand-600 focus:ring-brand-600/15 rounded-xl text-ink text-sm focus:outline-none focus:ring-2 transition-colors cursor-pointer"
                >
                  <option value="">-- Chọn nhà sản xuất --</option>
                  {manufacturers.map((mf) => (
                    <option key={mf.MaNhaSanXuat} value={String(mf.MaNhaSanXuat)}>
                      {mf.TenNhaSanXuat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Mô tả sản phẩm */}
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Mô tả sản phẩm
              </label>
              <textarea
                value={moTa}
                onChange={(e) => {
                  setMoTa(e.target.value);
                  markDirty();
                }}
                placeholder="Mô tả chi tiết về phiên bản sản phẩm, tính năng nổi bật..."
                rows={4}
                className="w-full px-3.5 py-2.5 bg-surface-card border border-line focus:border-brand-600 focus:ring-brand-600/15 rounded-xl text-ink text-sm placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors resize-y"
              />
            </div>
          </div>

          {/* Block 2: Ảnh Đại Diện Sản Phẩm */}
          <div className="lg:col-span-5 bg-surface-card border border-line rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-brand-600" aria-hidden="true" />
                <span>Ảnh đại diện sản phẩm</span>
                <span className="text-status-danger">*</span>
              </h2>
              {imagePreview && (
                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-surface-subtle text-ink-secondary">
                  {imageMode === 'file' ? 'Tệp từ máy' : 'URL trực tiếp'}
                </span>
              )}
            </div>

            {/* Mode Switcher Tabs */}
            <div className="grid grid-cols-2 gap-1.5 bg-surface-subtle p-1 rounded-xl">
              <button
                type="button"
                onClick={() => handleTabSwitch('file')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  imageMode === 'file'
                    ? 'bg-surface-card text-brand-700'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tải ảnh từ máy</span>
              </button>
              <button
                type="button"
                onClick={() => handleTabSwitch('url')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  imageMode === 'url'
                    ? 'bg-surface-card text-brand-700'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Link className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Dán URL ảnh</span>
              </button>
            </div>

            {/* Input & Preview Section */}
            <div className="space-y-4">
              {imageMode === 'file' ? (
                <label
                  className={`flex flex-col items-center justify-center w-full h-32 border-2 border-dashed ${
                    errors.anh
                      ? 'border-status-danger bg-status-danger-bg/50'
                      : 'border-line-strong hover:border-brand-600 bg-surface-subtle/60 hover:bg-brand-50/40'
                  } rounded-xl cursor-pointer transition-colors group`}
                >
                  <div className="flex flex-col items-center justify-center py-3 text-center px-4">
                    <Upload className="w-6 h-6 text-ink-subtle group-hover:text-brand-600 transition-colors mb-1.5" aria-hidden="true" />
                    <p className="text-xs text-ink-secondary">
                      <span className="font-semibold text-brand-700">Bấm để chọn file ảnh</span> hoặc kéo thả vào đây
                    </p>
                    <p className="text-xs text-ink-subtle mt-1">
                      Định dạng: .png, .jpg, .jpeg, .webp (Tối đa 5MB)
                    </p>
                  </div>
                  <input
                    type="file"
                    accept="image/png, image/jpeg, image/jpg, image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                    Nhập/Dán URL hình ảnh công khai
                  </label>
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={handleUrlInputChange}
                    placeholder="https://images.unsplash.com/photo-..."
                    className={`w-full px-3.5 py-2.5 bg-surface-card border ${
                      errors.anh || imageLoadError
                        ? 'border-status-danger focus:ring-status-danger/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    } rounded-xl text-ink text-sm placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors`}
                  />
                </div>
              )}

              {errors.anh && (
                <p className="text-xs text-status-danger-text font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 text-status-danger" aria-hidden="true" />
                  <span>{errors.anh}</span>
                </p>
              )}

              {imageMode === 'url' && imageLoadError && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-status-warning-bg text-status-warning-text text-xs font-medium">
                  <AlertTriangle className="w-4 h-4 text-status-warning-strong shrink-0" aria-hidden="true" />
                  <span>Đường dẫn ảnh không khả dụng hoặc bị chặn (vui lòng kiểm tra lại link).</span>
                </div>
              )}

              {/* Preview Thumbnail Container */}
              <div className="pt-3 border-t border-line">
                <label className="block text-xs font-semibold text-ink-secondary mb-2">
                  Xem trước hình ảnh
                </label>
                {imagePreview ? (
                  <div className="relative group w-44 h-44 rounded-2xl border border-line bg-surface-subtle overflow-hidden flex items-center justify-center mx-auto sm:mx-0">
                    <img
                      src={imagePreview}
                      alt="Xem trước ảnh sản phẩm"
                      className={`w-full h-full object-cover ${
                        imageLoadError ? 'opacity-30' : ''
                      }`}
                      onError={() => setImageLoadError(true)}
                      onLoad={() => setImageLoadError(false)}
                    />
                    {imageLoadError && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center bg-ink/70 text-status-warning">
                        <AlertTriangle className="w-7 h-7 mb-1" aria-hidden="true" />
                        <span className="text-xs font-semibold text-white">Lỗi tải ảnh</span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleClearImage}
                      className="absolute top-2 right-2 w-7 h-7 bg-ink/80 hover:bg-status-danger rounded-full flex items-center justify-center text-white transition-colors z-10 cursor-pointer"
                      title="Xóa ảnh"
                      aria-label="Xóa ảnh"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="w-44 h-44 rounded-2xl border border-dashed border-line-strong bg-surface-subtle/60 flex flex-col items-center justify-center text-ink-subtle mx-auto sm:mx-0 space-y-1">
                    <ImageIcon className="w-8 h-8 stroke-[1.5]" aria-hidden="true" />
                    <span className="text-xs font-medium">Chưa có ảnh</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── ROW 2: Danh sách Màu sắc của phiên bản ── */}
        <div className="bg-surface-card border border-line rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
            <div>
              <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                <Palette className="w-4 h-4 text-brand-600" aria-hidden="true" />
                <span>Danh sách Màu sắc của phiên bản</span>
                <span className="text-status-danger">*</span>
              </h2>
              <p className="text-xs text-ink-muted mt-1">
                Tất cả màu sắc trong phiên bản này dùng chung giá bán{' '}
                <strong className="text-brand-700 tabular-nums">
                  {Number(gia) > 0 ? formatVND(gia) : 'của phiên bản'}
                </strong>
                {dungLuong.trim() ? (
                  <>
                    {' '}và dung lượng <strong className="text-ink">{dungLuong.trim()}</strong>
                  </>
                ) : null}
                .
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {siblingGroupData && (
                <button
                  type="button"
                  onClick={handleCopyFromSiblingGroup}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-surface-subtle hover:bg-surface-hover border border-line rounded-xl text-xs font-semibold text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                  title={`Kế thừa ${siblingGroupData.colors.length} màu sắc & ảnh từ ${
                    siblingGroupData.sourceProduct?.TenSanPham || siblingGroupData.groupName
                  }`}
                >
                  <Copy className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />
                  <span>Sao chép màu sắc &amp; ảnh từ phiên bản cùng nhóm</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleAddVariant}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-xl text-xs font-semibold text-brand-700 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Thêm màu sắc</span>
              </button>
            </div>
          </div>

          {errors.variants && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-status-danger-bg text-status-danger-text text-xs font-medium">
              <AlertCircle className="w-4 h-4 text-status-danger shrink-0" aria-hidden="true" />
              <span>{errors.variants}</span>
            </div>
          )}

          {/* Danh sách từng dòng màu sắc (flat tonal rows, zero card-in-card borders) */}
          <div className="divide-y divide-line">
            {variants.map((variant, idx) => {
              const rowErr = variantErrors[variant.localId] || {};
              const tonKhoNum = Number(variant.tonKho) || 0;
              const cannotDelete = variants.length <= 1 || tonKhoNum > 0;

              return (
                <div
                  key={variant.localId}
                  className="flex flex-col sm:flex-row items-start sm:items-center gap-4 py-4 first:pt-1 last:pb-1"
                >
                  {/* BÊN TRÁI: Upload / Preview Ảnh màu (AnhBienThe) */}
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="relative w-20 h-20 rounded-xl border border-line bg-surface-subtle overflow-hidden flex items-center justify-center group">
                      {variant.imagePreview ? (
                        <>
                          <img
                            src={variant.imagePreview}
                            alt={variant.mauSac || `Màu ${idx + 1}`}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleClearVariantImage(variant.localId)}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-ink/80 hover:bg-status-danger text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            title="Xóa ảnh màu"
                            aria-label="Xóa ảnh màu"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <label className="w-full h-full flex flex-col items-center justify-center text-ink-subtle hover:text-brand-600 hover:bg-brand-50/50 cursor-pointer transition-colors p-1 text-center">
                          <Upload className="w-5 h-5 mb-1" aria-hidden="true" />
                          <span className="text-[11px] font-medium leading-tight">Ảnh màu</span>
                          <input
                            type="file"
                            accept="image/png, image/jpeg, image/jpg, image/webp"
                            onChange={(e) => handleVariantFileChange(variant.localId, e)}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-card border border-line hover:border-brand-600 hover:text-brand-700 text-ink-secondary text-xs font-semibold cursor-pointer transition-colors">
                        <Upload className="w-3 h-3" aria-hidden="true" />
                        <span>{variant.imagePreview ? 'Đổi ảnh' : 'Tải ảnh'}</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/jpg, image/webp"
                          onChange={(e) => handleVariantFileChange(variant.localId, e)}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleToggleVariantUrlInput(variant.localId)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                          variant.showUrlInput
                            ? 'bg-brand-50 border-brand-200 text-brand-700'
                            : 'bg-surface-card border-line text-ink-muted hover:border-line-strong hover:text-ink'
                        }`}
                      >
                        <Link className="w-3 h-3" aria-hidden="true" />
                        <span>URL ảnh</span>
                      </button>
                    </div>
                  </div>

                  {/* BÊN PHẢI: Tên màu sắc (MauSac) & Tồn kho hiện tại (chỉ đọc) + Xóa */}
                  <div className="flex-1 w-full space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                      {/* Tên màu sắc */}
                      <div className="sm:col-span-8">
                        <label className="block text-xs font-semibold text-ink-secondary mb-1">
                          Tên màu sắc <span className="text-status-danger">*</span>
                        </label>
                        <input
                          type="text"
                          value={variant.mauSac}
                          onChange={(e) =>
                            handleVariantChange(variant.localId, 'mauSac', e.target.value)
                          }
                          placeholder="Titan Sa Mạc"
                          className={`w-full px-3.5 py-2 bg-surface-card border ${
                            rowErr.mauSac
                              ? 'border-status-danger focus:ring-status-danger/20'
                              : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                          } rounded-xl text-ink text-sm font-medium placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors`}
                        />
                        {variant.maSKU && (
                          <p className="mt-1 text-xs font-mono text-ink-subtle">
                            SKU: {variant.maSKU}
                          </p>
                        )}
                        {rowErr.mauSac && (
                          <p className="mt-1 text-xs text-status-danger-text font-medium">
                            {rowErr.mauSac}
                          </p>
                        )}
                      </div>

                      {/* Tồn kho hiện tại (chỉ đọc) */}
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-semibold text-ink-secondary mb-1">
                          Tồn kho hiện tại
                        </label>
                        <input
                          type="text"
                          value={tonKhoNum}
                          readOnly
                          tabIndex={-1}
                          className="w-full px-3.5 py-2 bg-surface-subtle border border-line rounded-xl text-ink text-sm font-bold tabular-nums text-right cursor-default focus:outline-none"
                        />
                      </div>

                      {/* Nút Xóa */}
                      <div className="sm:col-span-1 flex sm:flex-col items-center justify-end sm:pt-6">
                        <button
                          type="button"
                          onClick={() => handleRemoveVariant(variant.localId)}
                          disabled={cannotDelete}
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-subtle hover:text-status-danger hover:bg-status-danger-bg transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          title={
                            variants.length <= 1
                              ? 'Phiên bản phải có ít nhất 1 màu sắc'
                              : tonKhoNum > 0
                              ? 'Không thể xóa màu sắc đang còn tồn kho'
                              : 'Xóa màu sắc này'
                          }
                          aria-label="Xóa màu sắc"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Ô dán URL ảnh màu (chỉ hiển thị khi bấm nút URL ảnh) */}
                    {variant.showUrlInput && (
                      <div>
                        <input
                          type="url"
                          value={variant.anhBienThe}
                          onChange={(e) =>
                            handleVariantUrlChange(variant.localId, e.target.value)
                          }
                          placeholder="https://example.com/color-image.jpg"
                          className="w-full px-3 py-1.5 bg-surface-card border border-line focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 rounded-lg text-xs text-ink placeholder-ink-subtle focus:outline-none transition-colors"
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── ROW 3: Thông số kỹ thuật động (Dynamic Specs) ── */}
        <div className="bg-surface-card border border-line rounded-2xl p-6">
          {/* Section Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4 mb-5">
            <div>
              <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                <Layers className="w-4 h-4 text-brand-600" aria-hidden="true" />
                <span>Thông số kỹ thuật động</span>
              </h2>
              <p className="text-xs text-ink-muted mt-1">
                Phân loại thông số theo từng nhóm (Màn hình, Hiệu năng, Pin &amp; Sạc, Camera...)
              </p>
            </div>

            <button
              type="button"
              onClick={handleAddGroup}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-xl text-xs font-semibold text-brand-700 transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Thêm nhóm thông số</span>
            </button>
          </div>

          {specGroups.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-line-strong rounded-xl space-y-3 bg-surface-subtle/50">
              <Layers className="w-9 h-9 text-ink-subtle mx-auto" aria-hidden="true" />
              <p className="text-sm text-ink-muted">Chưa có nhóm thông số nào được tạo.</p>
              <button
                type="button"
                onClick={handleAddGroup}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-surface-card hover:bg-surface-hover text-brand-700 text-xs font-semibold rounded-xl border border-line transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tạo nhóm thông số đầu tiên</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {specGroups.map((group, gIdx) => (
                <div
                  key={group.id}
                  className="bg-surface-subtle/75 rounded-xl p-4 sm:p-5"
                >
                  {/* Header Nhóm */}
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div className="flex-1 flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-brand-50 text-brand-700 text-xs font-bold tabular-nums flex items-center justify-center shrink-0">
                        {gIdx + 1}
                      </span>
                      <input
                        type="text"
                        value={group.name}
                        onChange={(e) => handleGroupChange(group.id, e.target.value)}
                        placeholder="Màn hình, Pin & Sạc, Camera..."
                        className="flex-1 min-w-0 px-3 py-1.5 bg-surface-card border border-line rounded-lg text-ink font-semibold text-sm focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors placeholder-ink-subtle"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveGroup(group.id)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-subtle hover:text-status-danger hover:bg-status-danger-bg transition-colors shrink-0 cursor-pointer"
                      title="Xóa nhóm thông số này"
                      aria-label="Xóa nhóm thông số"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Danh sách dòng thông số */}
                  <div className="space-y-2.5">
                    {group.items.map((item) => (
                      <div
                        key={item.id}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                      >
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => handleItemChange(group.id, item.id, 'name', e.target.value)}
                          placeholder="Kích thước, RAM..."
                          className="sm:col-span-4 w-full px-3 py-2 bg-surface-card border border-line rounded-lg text-ink text-xs placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                        />

                        <textarea
                          value={item.value}
                          onChange={(e) => handleItemChange(group.id, item.id, 'value', e.target.value)}
                          placeholder="6.7 inch Super Retina XDR"
                          rows={2}
                          className="sm:col-span-7 w-full px-3 py-2 bg-surface-card border border-line rounded-lg text-ink text-xs placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors resize-none"
                        />

                        <div className="sm:col-span-1 flex justify-center sm:justify-end">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(group.id, item.id)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-subtle hover:text-status-danger hover:bg-status-danger-bg transition-colors shrink-0 cursor-pointer"
                            title="Xóa dòng thông số này"
                            aria-label="Xóa dòng thông số"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Nút Thêm dòng */}
                  <div className="mt-3 pt-3 border-t border-line">
                    <button
                      type="button"
                      onClick={() => handleAddItem(group.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-800 py-1.5 px-3 rounded-lg hover:bg-brand-50 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Thêm dòng thông số</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </form>

      {/* ── Modal Confirmation: Unsaved Changes Guard ── */}
      {showExitConfirm &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowExitConfirm(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md bg-surface-card rounded-2xl p-6 shadow-modal space-y-4 animate-modal-in"
            >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-status-warning-bg flex items-center justify-center text-status-warning-strong shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-ink">Xác nhận rời khỏi trang</h3>
                <p className="text-xs text-ink-muted">Dữ liệu vừa nhập chưa được lưu</p>
              </div>
            </div>

            <div className="bg-surface-subtle/75 rounded-xl p-3.5 text-sm text-ink-secondary">
              Bạn có chắc chắn muốn rời khỏi trang không? Mọi thay đổi chưa lưu sẽ bị mất hoàn toàn.
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
              >
                Tiếp tục chỉnh sửa
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsDirty(false);
                  setShowExitConfirm(false);
                  navigate('/admin/products');
                }}
                className="px-4 py-2 rounded-xl bg-accent-600 hover:bg-accent-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Đồng ý thoát
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
};

export default ProductFormPage;
