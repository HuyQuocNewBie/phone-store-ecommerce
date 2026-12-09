import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Edit3,
  Lock,
  Users,
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import ProfileEditModal from '../../components/user/ProfileEditModal';
import ChangePasswordDrawer from '../../components/user/ChangePasswordDrawer';
import { profileService } from '../../services/profileService';
import { addressService } from '../../services/addressService';

const formatDateVN = (dateString) => {
  if (!dateString) return 'Chưa cập nhật';
  try {
    const raw = String(dateString).trim().split('T')[0];
    if (
      !raw ||
      raw === '1970-01-01' ||
      raw === '1969-12-31' ||
      raw === '0000-00-00' ||
      raw === '01/01/1970' ||
      raw === '31/12/1969' ||
      raw === '01/01/2000' ||
      raw === 'null' ||
      raw === 'undefined'
    ) {
      return 'Chưa cập nhật';
    }

    const parts = raw.split('-');
    if (parts.length === 3) {
      const [y, m, d] = parts;
      if (y && m && d) {
        const formatted = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
        if (formatted === '01/01/1970' || formatted === '31/12/1969') {
          return 'Chưa cập nhật';
        }
        return formatted;
      }
    }
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) {
      if (raw === '01/01/1970' || raw === '31/12/1969') {
        return 'Chưa cập nhật';
      }
      return raw;
    }
    return 'Chưa cập nhật';
  } catch {
    return 'Chưa cập nhật';
  }
};

const ProfilePage = () => {
  const { user: authUser, updateUser } = useAuth();
  const [profileData, setProfileData] = useState(authUser || {});
  const [defaultAddress, setDefaultAddress] = useState('');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const fetchProfileAndAddresses = useCallback(async () => {
    try {
      const [profileRes, addressRes] = await Promise.allSettled([
        profileService.getProfile(),
        addressService.getAddresses(),
      ]);

      let backendUser = {};
      if (profileRes.status === 'fulfilled' && profileRes.value?.data) {
        backendUser = profileRes.value.data;
      }

      let defaultAddrStr = backendUser?.DiaChiMacDinh || null;
      if (addressRes.status === 'fulfilled') {
        const rawAddrs = addressRes.value?.data;
        const addressList = Array.isArray(rawAddrs)
          ? rawAddrs
          : Array.isArray(rawAddrs?.data)
          ? rawAddrs.data
          : [];

        if (addressList.length > 0) {
          const defaultRecord =
            addressList.find(
              (item) => item.LaMacDinh === 1 || item.LaMacDinh === true || item.LaMacDinh === '1'
            ) || addressList[0];

          if (defaultRecord) {
            const parts = [
              defaultRecord.DiaChiNha,
              defaultRecord.PhuongXa,
              defaultRecord.QuanHuyen,
              defaultRecord.TinhThanh,
            ].filter((p) => p && String(p).trim() !== '');

            if (parts.length > 0) {
              defaultAddrStr = parts.join(', ');
            }
          }
        }
      }

      const resolvedAddress = defaultAddrStr || backendUser?.DiaChi || null;

      setDefaultAddress(resolvedAddress);

      const mergedProfile = {
        ...backendUser,
        DiaChiMacDinh: resolvedAddress,
      };

      setProfileData((prev) => ({
        ...(prev || {}),
        ...mergedProfile,
      }));

      if (updateUser) {
        updateUser(mergedProfile);
      }
    } catch (err) {
      console.error('Không thể tải thông tin hồ sơ & địa chỉ:', err);
    }
  }, [updateUser]);

  useEffect(() => {
    fetchProfileAndAddresses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const user = { ...(authUser || {}), ...(profileData || {}) };

  const displayName =
    user?.HoTen ||
    user?.TaiKhoan ||
    user?.name ||
    user?.displayName ||
    (user?.Email ? user.Email.split('@')[0] : 'Chưa cập nhật');

  const initialLetter = displayName.charAt(0).toUpperCase();
  const displayEmail = user?.Email || 'Chưa cập nhật';

  const rawPhone = user?.SoDienThoai;
  const displayPhone =
    rawPhone &&
    rawPhone !== '0901 234 567' &&
    rawPhone !== 'null' &&
    rawPhone !== 'undefined' &&
    String(rawPhone).trim() !== ''
      ? String(rawPhone).trim()
      : 'Chưa cập nhật';

  const rawGender = user?.GioiTinh;
  let displayGender = 'Chưa cập nhật';
  if (
    rawGender !== null &&
    rawGender !== undefined &&
    rawGender !== 'null' &&
    rawGender !== 'undefined' &&
    String(rawGender).trim() !== ''
  ) {
    const g = String(rawGender).trim().toLowerCase();
    if (g === 'nam' || g === '1' || g === 1 || g === 'male') {
      displayGender = 'Nam';
    } else if (g === 'nữ' || g === 'nu' || g === '0' || g === 0 || g === 'female') {
      displayGender = 'Nữ';
    } else if (g === 'khác' || g === 'khac' || g === 'other') {
      displayGender = 'Khác';
    } else {
      displayGender = String(rawGender);
    }
  }

  const displayBirthday = formatDateVN(user?.NgaySinh);

  const displayAvatar =
    user?.AnhDaiDien ||
    user?.avatar ||
    user?.picture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=1D4ED8&color=fff&size=256&bold=true`;

  const rawAddress = defaultAddress || user?.DiaChiMacDinh || user?.DiaChi;
  const finalAddressStr =
    rawAddress &&
    !String(rawAddress).includes('Điện Biên Phủ') &&
    rawAddress !== 'null' &&
    rawAddress !== 'undefined' &&
    String(rawAddress).trim() !== ''
      ? String(rawAddress).trim()
      : 'Chưa cập nhật';

  const totalFields = 6;
  let filledCount = 0;
  if (displayName && displayName !== 'Chưa cập nhật') filledCount++;
  if (displayEmail && displayEmail !== 'Chưa cập nhật') filledCount++;
  if (displayPhone && displayPhone !== 'Chưa cập nhật') filledCount++;
  if (displayGender && displayGender !== 'Chưa cập nhật') filledCount++;
  if (displayBirthday && displayBirthday !== 'Chưa cập nhật') filledCount++;
  if (finalAddressStr && finalAddressStr !== 'Chưa cập nhật') filledCount++;
  const completionPercent = Math.round((filledCount / totalFields) * 100);

  const profileFields = [
    {
      label: 'Họ và tên',
      value: displayName,
      icon: User,
      tone: 'bg-brand-50 text-brand-700',
    },
    {
      label: 'Địa chỉ Email',
      value: displayEmail,
      icon: Mail,
      tone: 'bg-brand-50 text-brand-700',
    },
    {
      label: 'Số điện thoại',
      value: displayPhone,
      icon: Phone,
      tone: 'bg-status-success-bg text-status-success-strong',
      tabular: true,
    },
    {
      label: 'Giới tính',
      value: displayGender,
      icon: Users,
      tone: 'bg-surface-subtle text-ink-secondary',
    },
    {
      label: 'Ngày sinh',
      value: displayBirthday,
      icon: Calendar,
      tone: 'bg-accent-50 text-accent-700',
      tabular: true,
    },
  ];

  return (
    <div className="space-y-5">
      {/* ── Hero Profile Card ── */}
      <section className="bg-surface-card rounded-2xl border border-line p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative shrink-0">
            {!avatarError && displayAvatar ? (
              <img
                src={displayAvatar}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-line"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-brand-700 text-white font-display font-bold flex items-center justify-center text-2xl">
                {initialLetter}
              </div>
            )}
            <div
              className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-status-success text-white flex items-center justify-center ring-2 ring-surface-card"
              title="Tài khoản đã xác thực"
            >
              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1
                className="font-display text-xl sm:text-2xl font-extrabold text-ink truncate"
                title={displayName}
              >
                {displayName}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 border border-brand-200">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{user?.MaVaiTro === 1 ? 'Quản trị viên' : 'Thành viên SmartZone'}</span>
              </span>
            </div>
            <p className="text-sm text-ink-muted mt-1 truncate">{displayEmail}</p>
            <p
              className={`text-xs font-semibold mt-1.5 inline-flex items-center gap-1.5 tabular-nums ${
                completionPercent === 100
                  ? 'text-status-success-text'
                  : 'text-status-warning-text'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full inline-block ${
                  completionPercent === 100 ? 'bg-status-success' : 'bg-status-warning'
                }`}
              />
              {completionPercent === 100
                ? 'Đã hoàn thiện đầy đủ thông tin tài khoản'
                : `Hồ sơ hoàn thiện ${completionPercent}% (${filledCount}/${totalFields} mục)`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsEditModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-5 h-10 bg-brand-700 hover:bg-brand-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer shrink-0 self-start md:self-auto"
        >
          <Edit3 className="w-4 h-4" aria-hidden="true" />
          <span>Chỉnh sửa thông tin</span>
        </button>
      </section>

      {/* ── Main Profile Details (Segmented Grid — Zero Card-in-Card) ── */}
      <section className="bg-surface-card rounded-2xl border border-line overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-line-subtle flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-ink">Thông tin cá nhân</h2>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            Hoàn thiện {completionPercent}%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-line-subtle">
          {profileFields.map(({ label, value, icon: FieldIcon, tone, tabular }) => {
            const isEmpty = value === 'Chưa cập nhật';
            return (
              <div key={label} className="bg-surface-card p-4 sm:p-5 flex items-center gap-3.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone}`}
                >
                  <FieldIcon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-ink-muted">{label}</p>
                  <p
                    className={`text-sm mt-0.5 truncate ${tabular ? 'tabular-nums' : ''} ${
                      isEmpty ? 'text-ink-subtle italic font-normal' : 'font-semibold text-ink'
                    }`}
                    title={value}
                  >
                    {value}
                  </p>
                </div>
              </div>
            );
          })}

          {/* Completion cell to keep 3-col grid balanced on lg */}
          <div className="hidden lg:flex bg-surface-card p-5 flex-col justify-center gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink-muted">Mức độ hoàn thiện</span>
              <span className="font-bold text-brand-700 tabular-nums">{completionPercent}%</span>
            </div>
            <div className="h-2 rounded-full bg-surface-subtle overflow-hidden">
              <div
                className="h-full rounded-full bg-brand-700 transition-all duration-300"
                style={{ width: `${completionPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Default Delivery Address Strip */}
        <div className="p-4 sm:p-5 border-t border-line-subtle bg-canvas/50 flex items-start sm:items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-accent-50 text-accent-700 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
            <MapPin className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs font-medium text-ink-muted">Địa chỉ giao hàng mặc định</p>
                {finalAddressStr !== 'Chưa cập nhật' && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-accent-50 text-accent-700 border border-accent-200">
                    Mặc định
                  </span>
                )}
              </div>
              <Link
                to="/user/addresses"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline shrink-0"
              >
                <span>Quản lý sổ địa chỉ</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
            <p
              className={`text-sm mt-1 leading-relaxed break-words ${
                finalAddressStr === 'Chưa cập nhật'
                  ? 'text-ink-subtle italic font-normal'
                  : 'font-semibold text-ink'
              }`}
            >
              {finalAddressStr}
            </p>
          </div>
        </div>
      </section>

      {/* ── Security / Password Card ── */}
      <section className="bg-surface-card rounded-2xl border border-line p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-accent-50 text-accent-700 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-ink">
                Bảo mật &amp; Đổi mật khẩu
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Đổi mật khẩu định kỳ để bảo vệ tài khoản và thông tin đơn hàng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsChangePasswordOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 h-10 border border-brand-200 hover:border-brand-700 hover:bg-brand-50 text-brand-700 rounded-xl text-sm font-semibold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>Đổi mật khẩu</span>
          </button>
        </div>
      </section>

      {/* ── Modal Chỉnh sửa hồ sơ ── */}
      <ProfileEditModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        userData={user}
        onSuccess={(updatedUser) => {
          setProfileData(updatedUser);
          if (updateUser) {
            updateUser(updatedUser);
          }
          fetchProfileAndAddresses();
        }}
      />

      {/* ── Drawer Đổi Mật Khẩu ── */}
      <ChangePasswordDrawer
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
      />
    </div>
  );
};

export default ProfilePage;
