import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from '@/hooks/useAuth';

import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { SiswaPage } from '@/pages/master/SiswaPage';
import { GuruPage } from '@/pages/master/GuruPage';
import { ProgramPage } from '@/pages/master/ProgramPage';
import { AbsensiGuruAdminPage } from '@/pages/master/AbsensiGuruAdminPage';
import { HariLiburPage, IzinGuruAdminPage } from '@/pages/master/IzinLiburPage';
import { JadwalKelasKosongPage } from '@/pages/akademik/JadwalKelasKosongPage';
import { KelasPage } from '@/pages/akademik/KelasPage';
import { MonitorHarianPage } from '@/pages/akademik/MonitorHarianPage';
import { PerkembanganPage } from '@/pages/akademik/PerkembanganPage';
import { LeaderboardGuruPage } from '@/pages/akademik/LeaderboardGuruPage';
import { PembayaranPage } from '@/pages/keuangan/PembayaranPage';
import { PaketSppPage } from '@/pages/keuangan/PaketSppPage';
import { JatuhTempoPage } from '@/pages/keuangan/JatuhTempoPage';
import { PengeluaranPage } from '@/pages/keuangan/PengeluaranPage';
import { CashflowHarianPage } from '@/pages/keuangan/CashflowHarianPage';
import { GajiGuruPage, RegisterGajiPage } from '@/pages/keuangan/GajiGuruPage';
import { ModulPage } from '@/pages/keuangan/ModulPage';
import { AsetModalPage, TargetBulananPage } from '@/pages/keuangan/TargetAsetPage';
import { LabaRugiPage } from '@/pages/keuangan/LabaRugiPage';
import { PengaturanPage } from '@/pages/PengaturanPage';
import { ProfilPage, UsersPage } from '@/pages/UsersPage';
import { GuruAbsensiPage } from '@/pages/guru/GuruAbsensiPage';
import { GuruIzinPage, GuruJadwalPage, GuruSlipGajiPage } from '@/pages/guru/GuruExtrasPage';
import { OrtuDashboardPage } from '@/pages/ortu/OrtuDashboardPage';
import { OrtuKehadiranPage, OrtuPembayaranPage, OrtuPerkembanganPage } from '@/pages/ortu/OrtuPages';
import { KumpulanSopPage, SopGuruPage, SopOrtuPage } from '@/pages/informasi/SopPage';
import { PrestasiPage } from '@/pages/informasi/PrestasiPage';
import { TestimoniPage } from '@/pages/informasi/TestimoniPage';
import { RapatBulananPage } from '@/pages/informasi/RapatBulananPage';
import { MateriBankSoalPage } from '@/pages/akademik/MateriBankSoalPage';
import { TrialClassPage } from '@/pages/akademik/TrialClassPage';
import { AbsensiSiswaPage } from '@/pages/akademik/AbsensiSiswaPage';
import { JadwalPenggantiPage } from '@/pages/akademik/JadwalPenggantiPage';
import { LandingPromoPage } from '@/pages/public/LandingPromoPage';
import { FotoKegiatanPage } from '@/pages/informasi/FotoKegiatanPage';
import { PendaftaranSiswaPage } from '@/pages/informasi/PendaftaranSiswaPage';

function getHomePath(role) {
  if (role === 'guru') return '/guru/absensi';
  if (role === 'ortu') return '/ortu';
  return '/dashboard';
}

function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-8 h-8 rounded-full border-4 border-[#7C1248] border-t-transparent animate-spin" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={getHomePath(user.role)} replace />;
  }
  return children;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-8 h-8 rounded-full border-4 border-[#7C1248] border-t-transparent animate-spin" />
      </div>
    );
  }
  if (!user) return <LandingPromoPage />;
  return <Navigate to={getHomePath(user.role)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{ duration: 3500 }} />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/promo" element={<LandingPromoPage />} />
          <Route path="/daftar" element={<LandingPromoPage />} />
          <Route path="/pendaftaran" element={<LandingPromoPage />} />
          <Route path="/" element={<HomeRedirect />} />

          {/* Owner & Admin */}
          <Route path="/dashboard" element={<ProtectedRoute roles={['owner', 'admin']}><DashboardPage /></ProtectedRoute>} />
          <Route path="/master/siswa" element={<ProtectedRoute roles={['owner', 'admin']}><SiswaPage /></ProtectedRoute>} />
          <Route path="/master/guru" element={<ProtectedRoute roles={['owner', 'admin']}><GuruPage /></ProtectedRoute>} />
          <Route path="/master/absensi-guru" element={<ProtectedRoute roles={['owner', 'admin']}><AbsensiGuruAdminPage /></ProtectedRoute>} />
          <Route path="/master/izin-guru" element={<ProtectedRoute roles={['owner', 'admin']}><IzinGuruAdminPage /></ProtectedRoute>} />
          <Route path="/master/program" element={<ProtectedRoute roles={['owner', 'admin']}><ProgramPage /></ProtectedRoute>} />
          <Route path="/master/hari-libur" element={<ProtectedRoute roles={['owner', 'admin']}><HariLiburPage /></ProtectedRoute>} />

          <Route path="/akademik/jadwal" element={<ProtectedRoute roles={['owner', 'admin']}><JadwalKelasKosongPage /></ProtectedRoute>} />
          <Route path="/akademik/jadwal-pengganti" element={<ProtectedRoute roles={['owner', 'admin']}><JadwalPenggantiPage /></ProtectedRoute>} />
          <Route path="/akademik/kelas" element={<ProtectedRoute roles={['owner', 'admin']}><KelasPage /></ProtectedRoute>} />
          <Route path="/akademik/absensi-siswa" element={<ProtectedRoute roles={['owner', 'admin']}><AbsensiSiswaPage /></ProtectedRoute>} />
          <Route path="/akademik/monitor-harian" element={<ProtectedRoute roles={['owner', 'admin']}><MonitorHarianPage /></ProtectedRoute>} />
          <Route path="/akademik/perkembangan" element={<ProtectedRoute roles={['owner', 'admin']}><PerkembanganPage /></ProtectedRoute>} />
          <Route path="/akademik/materi-soal" element={<ProtectedRoute roles={['owner', 'admin', 'guru']}><MateriBankSoalPage /></ProtectedRoute>} />
          <Route path="/akademik/trial-class" element={<ProtectedRoute roles={['owner', 'admin']}><TrialClassPage /></ProtectedRoute>} />
          <Route path="/akademik/leaderboard-guru" element={<ProtectedRoute roles={['owner', 'admin']}><LeaderboardGuruPage /></ProtectedRoute>} />

          {/* SOP, Rapat, Prestasi & Testimoni */}
          <Route path="/informasi/kumpulan-sop" element={<ProtectedRoute roles={['owner', 'admin']}><KumpulanSopPage /></ProtectedRoute>} />
          <Route path="/informasi/sop-guru" element={<ProtectedRoute roles={['owner', 'admin', 'guru']}><SopGuruPage /></ProtectedRoute>} />
          <Route path="/informasi/sop-ortu" element={<ProtectedRoute roles={['owner', 'admin', 'ortu']}><SopOrtuPage /></ProtectedRoute>} />
          <Route path="/informasi/rapat-bulanan" element={<ProtectedRoute roles={['owner', 'admin', 'guru']}><RapatBulananPage /></ProtectedRoute>} />
          <Route path="/informasi/prestasi" element={<ProtectedRoute roles={['owner', 'admin', 'guru', 'ortu']}><PrestasiPage /></ProtectedRoute>} />
          <Route path="/informasi/testimoni" element={<ProtectedRoute roles={['owner', 'admin', 'guru', 'ortu']}><TestimoniPage /></ProtectedRoute>} />
          <Route path="/informasi/foto-kegiatan" element={<ProtectedRoute roles={['owner', 'admin']}><FotoKegiatanPage /></ProtectedRoute>} />
          <Route path="/informasi/pendaftaran" element={<ProtectedRoute roles={['owner', 'admin']}><PendaftaranSiswaPage /></ProtectedRoute>} />

          <Route path="/keuangan/pembayaran" element={<ProtectedRoute roles={['owner', 'admin']}><PembayaranPage /></ProtectedRoute>} />
          <Route path="/keuangan/paket-spp" element={<ProtectedRoute roles={['owner', 'admin']}><PaketSppPage /></ProtectedRoute>} />
          <Route path="/keuangan/jatuh-tempo" element={<ProtectedRoute roles={['owner', 'admin']}><JatuhTempoPage /></ProtectedRoute>} />
          <Route path="/keuangan/pengeluaran" element={<ProtectedRoute roles={['owner', 'admin']}><PengeluaranPage /></ProtectedRoute>} />
          <Route path="/keuangan/cashflow-harian" element={<ProtectedRoute roles={['owner', 'admin']}><CashflowHarianPage /></ProtectedRoute>} />
          <Route path="/keuangan/gaji" element={<ProtectedRoute roles={['owner', 'admin']}><GajiGuruPage /></ProtectedRoute>} />
          <Route path="/keuangan/register-gaji" element={<ProtectedRoute roles={['owner', 'admin']}><RegisterGajiPage /></ProtectedRoute>} />
          <Route path="/keuangan/modul" element={<ProtectedRoute roles={['owner', 'admin']}><ModulPage /></ProtectedRoute>} />
          <Route path="/keuangan/target" element={<ProtectedRoute roles={['owner', 'admin']}><TargetBulananPage /></ProtectedRoute>} />

          {/* Strictly Owner Only */}
          <Route path="/keuangan/aset-modal" element={<ProtectedRoute roles={['owner']}><AsetModalPage /></ProtectedRoute>} />
          <Route path="/keuangan/laba-rugi" element={<ProtectedRoute roles={['owner']}><LabaRugiPage /></ProtectedRoute>} />

          <Route path="/pengaturan" element={<ProtectedRoute roles={['owner', 'admin']}><PengaturanPage /></ProtectedRoute>} />
          <Route path="/pengaturan/users" element={<ProtectedRoute roles={['owner', 'admin']}><UsersPage /></ProtectedRoute>} />

          {/* Portal Guru */}
          <Route path="/guru/absensi" element={<ProtectedRoute roles={['guru']}><GuruAbsensiPage /></ProtectedRoute>} />
          <Route path="/guru/jadwal" element={<ProtectedRoute roles={['guru']}><GuruJadwalPage /></ProtectedRoute>} />
          <Route path="/guru/jadwal-pengganti" element={<ProtectedRoute roles={['guru']}><JadwalPenggantiPage /></ProtectedRoute>} />
          <Route path="/guru/absensi-siswa" element={<ProtectedRoute roles={['guru']}><AbsensiSiswaPage /></ProtectedRoute>} />
          <Route path="/guru/monitor-harian" element={<ProtectedRoute roles={['guru']}><MonitorHarianPage /></ProtectedRoute>} />
          <Route path="/guru/perkembangan" element={<ProtectedRoute roles={['guru']}><PerkembanganPage /></ProtectedRoute>} />
          <Route path="/guru/izin" element={<ProtectedRoute roles={['guru']}><GuruIzinPage /></ProtectedRoute>} />
          <Route path="/guru/slip-gaji" element={<ProtectedRoute roles={['guru']}><GuruSlipGajiPage /></ProtectedRoute>} />

          {/* Portal Orang Tua */}
          <Route path="/ortu" element={<ProtectedRoute roles={['ortu']}><OrtuDashboardPage /></ProtectedRoute>} />
          <Route path="/ortu/kehadiran" element={<ProtectedRoute roles={['ortu']}><OrtuKehadiranPage /></ProtectedRoute>} />
          <Route path="/ortu/jadwal-pengganti" element={<ProtectedRoute roles={['ortu']}><JadwalPenggantiPage /></ProtectedRoute>} />
          <Route path="/ortu/pembayaran" element={<ProtectedRoute roles={['ortu']}><OrtuPembayaranPage /></ProtectedRoute>} />
          <Route path="/ortu/perkembangan" element={<ProtectedRoute roles={['ortu']}><OrtuPerkembanganPage /></ProtectedRoute>} />

          <Route path="/profil" element={<ProtectedRoute><ProfilPage /></ProtectedRoute>} />
          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
