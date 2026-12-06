import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  BookOpen,
  CalendarDays,
  School,
  ClipboardList,
  Trophy,
  Wallet,
  CalendarClock,
  Receipt,
  Calculator,
  History,
  Target,
  Building2,
  Package,
  TrendingUp,
  FileBarChart2,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronDown,
  MapPin,
  FileCheck2,
  UserCircle,
  Layers,
  ArrowLeftRight,
  Award,
  MessageSquareHeart,
  BookOpenCheck,
  FolderKanban,
  Sparkles,
  NotebookPen,
  Clock,
  Camera,
  UserPlus,
  Globe,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { formatTanggalLengkap } from '@/utils/format';

function getMenuConfig(role, menuSidebarGuru = {}) {
  if (role === 'guru') {
    const items = [
      { to: '/guru/absensi', label: 'Absensi GPS', icon: MapPin, key: 'absensi' },
      { to: '/guru/jadwal', label: 'Jadwal & Kelas', icon: School, key: 'jadwal' },
      { to: '/guru/jadwal-pengganti', label: 'Jadwal Pengganti', icon: CalendarClock, key: 'jadwal_pengganti' },
      { to: '/guru/absensi-siswa', label: 'Absensi Jam Siswa', icon: Clock, key: 'absensi_siswa' },
      { to: '/guru/monitor-harian', label: 'Monitor Harian', icon: ClipboardList, key: 'monitor_harian' },
      { to: '/guru/perkembangan', label: 'Monthly Report', icon: FileBarChart2, key: 'perkembangan' },
      { to: '/akademik/materi-soal', label: 'Materi & Bank Soal', icon: NotebookPen, key: 'materi_soal' },
      { to: '/informasi/rapat-bulanan', label: 'Catatan Rapat Bulanan', icon: CalendarDays, key: 'rapat' },
      { to: '/informasi/sop-guru', label: 'SOP Guru', icon: BookOpenCheck, key: 'sop_guru' },
      { to: '/informasi/prestasi', label: 'Prestasi Siswa', icon: Award, key: 'prestasi' },
      { to: '/informasi/testimoni', label: 'Testimoni Orang Tua', icon: MessageSquareHeart, key: 'testimoni' },
      { to: '/guru/izin', label: 'Pengajuan Izin', icon: FileCheck2, key: 'izin' },
      { to: '/guru/slip-gaji', label: 'Slip Gaji Saya', icon: Receipt, key: 'slip_gaji' },
      { to: '/profil', label: 'Profil Saya', icon: UserCircle, key: 'profil' },
    ];
    return [
      {
        title: 'PORTAL GURU',
        items: items.filter((it) => it.key === 'profil' || menuSidebarGuru[it.key] !== false),
      },
    ];
  }

  if (role === 'ortu') {
    return [
      {
        title: 'PORTAL ORANG TUA',
        items: [
          { to: '/ortu', label: 'Ringkasan Anak', icon: LayoutDashboard },
          { to: '/ortu/kehadiran', label: 'Kehadiran & Jam Belajar', icon: ClipboardList },
          { to: '/ortu/jadwal-pengganti', label: 'Jadwal Pengganti', icon: CalendarClock },
          { to: '/ortu/pembayaran', label: 'Riwayat SPP', icon: Wallet },
          { to: '/ortu/perkembangan', label: 'Laporan Perkembangan', icon: FileBarChart2 },
          { to: '/informasi/sop-ortu', label: 'SOP Orang Tua', icon: BookOpenCheck },
          { to: '/informasi/prestasi', label: 'Prestasi Siswa', icon: Award },
          { to: '/informasi/testimoni', label: 'Testimoni Orang Tua', icon: MessageSquareHeart },
          { to: '/profil', label: 'Profil Akun', icon: UserCircle },
        ],
      },
    ];
  }

  const keuanganItems = [
    { to: '/keuangan/pembayaran', label: 'Pembayaran & Kuitansi', icon: Wallet },
    { to: '/keuangan/paket-spp', label: 'Paket SPP & Cicilan', icon: Layers },
    { to: '/keuangan/jatuh-tempo', label: 'Rekap Jatuh Tempo SPP', icon: CalendarClock },
    { to: '/keuangan/pengeluaran', label: 'Pengeluaran Unit', icon: Receipt },
    { to: '/keuangan/cashflow-harian', label: 'Cashflow Harian', icon: ArrowLeftRight },
    { to: '/keuangan/gaji', label: 'Rekap Gaji Guru', icon: Calculator },
    { to: '/keuangan/register-gaji', label: 'Register Gaji', icon: History },
    { to: '/keuangan/modul', label: 'Stok Modul & Piutang', icon: Package },
    { to: '/keuangan/target', label: 'Target Bulanan', icon: Target },
  ];

  if (role === 'owner') {
    keuanganItems.push(
      { to: '/keuangan/aset-modal', label: 'Aset & Modal Owner', icon: Building2 },
      { to: '/keuangan/laba-rugi', label: 'Laporan Laba Rugi', icon: TrendingUp }
    );
  }

  return [
    {
      title: 'UTAMA',
      items: [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
    },
    {
      title: 'MASTER DATA',
      collapsible: true,
      items: [
        { to: '/master/siswa', label: 'Siswa', icon: Users },
        { to: '/master/guru', label: 'Karyawan / Guru', icon: UserCheck },
        { to: '/master/absensi-guru', label: 'Rekap Absensi Guru', icon: MapPin },
        { to: '/master/izin-guru', label: 'Pengajuan Izin Guru', icon: FileCheck2 },
        { to: '/master/program', label: 'Program & Biaya', icon: BookOpen },
        { to: '/master/hari-libur', label: 'Hari Libur', icon: CalendarDays },
      ],
    },
    {
      title: 'MANAJEMEN SISWA',
      collapsible: true,
      items: [
        { to: '/akademik/jadwal', label: 'Jadwal & Kelas Kosong', icon: CalendarDays },
        { to: '/akademik/jadwal-pengganti', label: 'Jadwal Pengganti', icon: CalendarClock },
        { to: '/akademik/kelas', label: 'Data Kelas', icon: School },
        { to: '/akademik/absensi-siswa', label: 'Absensi Jam Siswa', icon: Clock },
        { to: '/akademik/monitor-harian', label: 'Monitor Harian', icon: ClipboardList },
        { to: '/akademik/perkembangan', label: 'Monthly Report Siswa', icon: FileBarChart2 },
        { to: '/akademik/materi-soal', label: 'Materi & Bank Soal', icon: NotebookPen },
        { to: '/akademik/trial-class', label: 'Program Trial Class', icon: Sparkles },
        { to: '/akademik/leaderboard-guru', label: 'Leaderboard Guru', icon: Trophy },
      ],
    },
    {
      title: 'WEB PROMOSI & PSB',
      collapsible: true,
      items: [
        { to: '/informasi/pendaftaran', label: 'Pendaftaran Siswa Baru', icon: UserPlus },
        { to: '/informasi/foto-kegiatan', label: 'Foto Kegiatan', icon: Camera },
        { to: '/promo', label: 'Halaman Promosi (Publik)', icon: Globe, newTab: true },
      ],
    },
    {
      title: 'INFORMASI & SOP',
      collapsible: true,
      items: [
        { to: '/informasi/kumpulan-sop', label: 'Kumpulan SOP', icon: FolderKanban },
        { to: '/informasi/sop-guru', label: 'SOP untuk Guru', icon: BookOpenCheck },
        { to: '/informasi/sop-ortu', label: 'SOP untuk Orang Tua', icon: BookOpenCheck },
        { to: '/informasi/rapat-bulanan', label: 'Catatan Rapat Bulanan', icon: CalendarDays },
        { to: '/informasi/prestasi', label: 'Prestasi Siswa', icon: Award },
        { to: '/informasi/testimoni', label: 'Testimoni Orang Tua', icon: MessageSquareHeart },
      ],
    },
    {
      title: 'KEUANGAN',
      collapsible: true,
      items: keuanganItems,
    },
    {
      title: 'SISTEM',
      collapsible: true,
      items: [
        { to: '/pengaturan', label: 'Pengaturan Sistem', icon: Settings },
        { to: '/pengaturan/users', label: 'Manajemen User', icon: Users },
        { to: '/profil', label: 'Profil Saya', icon: UserCircle },
      ],
    },
  ];
}

export function Layout({ children, title }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsedDesktop, setCollapsedDesktop] = useState(false);
  const [openGroups, setOpenGroups] = useState({
    'MASTER DATA': true,
    'MANAJEMEN SISWA': true,
    'WEB PROMOSI & PSB': true,
    KEUANGAN: true,
    SISTEM: false,
  });

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const groups = getMenuConfig(user?.role, user?.menu_sidebar_guru);

  const toggleGroup = (groupTitle) => {
    setOpenGroups((prev) => ({ ...prev, [groupTitle]: !prev[groupTitle] }));
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const roleBadgeLabel =
    user?.role === 'owner'
      ? 'Owner'
      : user?.role === 'admin'
      ? 'Administrator'
      : user?.role === 'guru'
      ? 'Guru Pengajar'
      : 'Orang Tua';

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-[100dvh] bg-[#261022] text-slate-200 flex flex-col transition-all duration-300 ease-in-out shrink-0 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsedDesktop ? 'lg:w-20' : 'w-64'}`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-3 overflow-hidden">
            <img
              src="/logo.jpeg"
              alt="Logo AHE"
              className="w-9 h-9 rounded-xl object-cover bg-white shrink-0"
            />
            {!collapsedDesktop && (
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-white truncate tracking-tight">Rumah Belajar</p>
                <p className="text-[10px] text-pink-200/80 truncate uppercase tracking-wider font-semibold">
                  Anak Hebat
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Info Mini */}
        {!collapsedDesktop && (
          <div className="px-4 py-3.5 border-b border-white/10 bg-white/[0.03]">
            <p className="text-sm font-semibold text-white truncate">{user?.nama}</p>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-pink-200 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              {roleBadgeLabel}
            </span>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
          {groups.map((group) => {
            const isOpen = !group.collapsible || openGroups[group.title] !== false;
            return (
              <div key={group.title}>
                {!collapsedDesktop && (
                  <button
                    type="button"
                    onClick={() => group.collapsible && toggleGroup(group.title)}
                    className="w-full flex items-center justify-between px-2.5 mb-1.5 text-[10px] font-bold tracking-wider text-pink-200/60 uppercase"
                  >
                    <span>{group.title}</span>
                    {group.collapsible && (
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? '' : '-rotate-90'}`} />
                    )}
                  </button>
                )}

                {isOpen && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          target={item.newTab ? '_blank' : undefined}
                          rel={item.newTab ? 'noreferrer' : undefined}
                          end={item.to === '/ortu' || item.to === '/dashboard' || item.to === '/pengaturan'}
                          className={({ isActive }) =>
                            `flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                              isActive
                                ? 'bg-[#7C1248] text-white shadow-sm'
                                : 'text-slate-300 hover:bg-white/10 hover:text-white'
                            }`
                          }
                          title={collapsedDesktop ? item.label : undefined}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          {!collapsedDesktop && <span className="truncate">{item.label}</span>}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Sign Out */}
        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsedDesktop && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsedDesktop((v) => !v)}
              className="hidden lg:inline-flex p-2 rounded-xl text-slate-500 hover:bg-slate-100"
              aria-label="Toggle sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base lg:text-lg font-bold text-slate-900 truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <span className="hidden md:inline text-xs font-medium text-slate-500">
              {formatTanggalLengkap(new Date())}
            </span>
            <div className="flex items-center gap-2 pl-2 sm:pl-3 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-[#7C1248]/10 text-[#7C1248] flex items-center justify-center font-bold text-xs shrink-0">
                {user?.nama?.[0]?.toUpperCase() || 'U'}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-bold text-slate-800">{user?.nama}</p>
                <p className="text-[11px] text-slate-500">{roleBadgeLabel}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Keluar"
                className="ml-1 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="sm:hidden">Keluar</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1400px] w-full mx-auto print:p-0 print:max-w-none">{children}</main>
      </div>
    </div>
  );
}
