import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { MapPin, LogIn, LogOut, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { StatusBadge } from '@/components/StatusBadge';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestGet, requestPost } from '@/utils/request';
import { formatTanggal, haversineDistance } from '@/utils/format';

export function GuruAbsensiPage() {
  const [hariIni, setHariIni] = useState(null);
  const [coords, setCoords] = useState(null);
  const [gpsError, setGpsError] = useState('');
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [history, setHistory] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loadingHistory, setLoadingHistory] = useState(true);

  const loadToday = useCallback(async () => {
    try {
      const res = await requestGet(API_ENDPOINTS.ABSENSI_GURU.HARI_INI);
      setHariIni(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }, []);

  const loadHistory = useCallback(async (page = 1, limit = pagination.limit) => {
    setLoadingHistory(true);
    try {
      const res = await requestGet(API_ENDPOINTS.ABSENSI_GURU.LIST, { page, limit });
      setHistory(res.data || []);
      setPagination(res.pagination);
    } catch {
      // Ignore
    } finally {
      setLoadingHistory(false);
    }
  }, [pagination.limit]);

  const detectLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Perangkat tidak mendukung GPS');
      return;
    }
    setLocating(true);
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        setLocating(false);
      },
      () => {
        setGpsError('Izin lokasi belum aktif. Mohon izinkan akses GPS browser Anda.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  useEffect(() => {
    loadToday();
    loadHistory(1, 10);
    detectLocation();
  }, [loadToday, detectLocation]);

  const cfg = hariIni?.config || {};
  const abs = hariIni?.absensi;
  const distance =
    coords && cfg.lokasi_lat && cfg.lokasi_lng
      ? haversineDistance(coords.latitude, coords.longitude, Number(cfg.lokasi_lat), Number(cfg.lokasi_lng))
      : null;
  const withinRadius = distance !== null && distance <= Number(cfg.radius_meter || 150);

  const handleAbsen = async (type) => {
    if (!coords) {
      toast.error('Lokasi GPS belum terdeteksi');
      return;
    }
    setSubmitting(true);
    try {
      const url = type === 'in' ? API_ENDPOINTS.ABSENSI_GURU.CHECK_IN : API_ENDPOINTS.ABSENSI_GURU.CHECK_OUT;
      const res = await requestPost(url, { latitude: coords.latitude, longitude: coords.longitude });
      toast.success(res.message);
      loadToday();
      loadHistory(1, pagination.limit);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    { key: 'tanggal', label: 'Tanggal', render: (r) => formatTanggal(r.tanggal) },
    {
      key: 'jam_datang',
      label: 'Jam Datang',
      render: (r) => (
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold tabular-nums">
              {r.jam_datang ? String(r.jam_datang).slice(11, 16) : '-'} ({r.jarak_datang_meter ?? '-'}m)
            </span>
            {r.jam_datang && <StatusBadge status={r.status_kedisiplinan} />}
          </div>
          {r.status_kedisiplinan === 'terlambat' && Number(r.menit_terlambat) > 0 && (
            <p className="text-xs text-rose-600 font-medium">Terlambat {r.menit_terlambat} menit</p>
          )}
        </div>
      ),
    },
    {
      key: 'jam_pulang',
      label: 'Jam Pulang',
      render: (r) => (
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold tabular-nums">
              {r.jam_pulang ? String(r.jam_pulang).slice(11, 16) : '-'}
            </span>
            {r.jam_pulang && r.status_pulang && <StatusBadge status={r.status_pulang} />}
          </div>
          {r.jam_pulang && r.status_pulang === 'pulang_awal' && (
            <p className="text-xs text-amber-700 font-medium">Pulang lebih awal {r.menit_selisih_pulang} menit</p>
          )}
          {r.jam_pulang && r.status_pulang === 'melebihi_jadwal' && (
            <p className="text-xs text-sky-700 font-medium">Melebihi jadwal {r.menit_selisih_pulang} menit</p>
          )}
          {r.jam_pulang && r.status_pulang === 'tepat_waktu' && (
            <p className="text-xs text-emerald-700 font-medium">Tepat Waktu</p>
          )}
        </div>
      ),
    },
  ];

  return (
    <Layout title="Absensi GPS Guru">
      <PageHeader
        title="Absensi Real-Time Guru"
        subtitle={`Jam Masuk: ${cfg.jam_masuk_baku || '08:00'} • Jam Pulang: ${cfg.jam_pulang_baku || '16:00'} • Radius Maks: ${cfg.radius_meter || 150}m`}
      />

      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                  withinRadius
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                {withinRadius ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                {distance !== null
                  ? withinRadius
                    ? `Dalam Radius (${distance} m)`
                    : `Di Luar Radius (${distance} m / maks ${cfg.radius_meter} m)`
                  : 'Mendeteksi Lokasi...'}
              </span>
              <button
                type="button"
                onClick={detectLocation}
                disabled={locating}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C1248] hover:underline"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${locating ? 'animate-spin' : ''}`} />
                Perbarui GPS
              </button>
            </div>
            {gpsError && <p className="text-xs text-rose-600">{gpsError}</p>}
            {coords && (
              <p className="text-xs text-slate-500 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)} (Akurasi ±{coords.accuracy}m)
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting || Boolean(abs?.jam_datang) || !coords}
              onClick={() => handleAbsen('in')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-bold transition-colors"
            >
              <LogIn className="w-4 h-4" />
              {abs?.jam_datang ? `Datang: ${String(abs.jam_datang).slice(11, 16)}` : 'Absen Datang'}
            </button>

            <button
              type="button"
              disabled={submitting || !abs?.jam_datang || Boolean(abs?.jam_pulang) || !coords}
              onClick={() => handleAbsen('out')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#7C1248] hover:bg-[#640D39] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-bold transition-colors"
            >
              <LogOut className="w-4 h-4" />
              {abs?.jam_pulang ? `Pulang: ${String(abs.jam_pulang).slice(11, 16)}` : 'Absen Pulang'}
            </button>
          </div>
        </div>
      </div>

      <h3 className="text-sm font-bold text-slate-800 mb-3">Riwayat Absensi Saya</h3>
      <DataTable
        columns={columns}
        data={history}
        loading={loadingHistory}
        pagination={pagination}
        onPageChange={(p) => loadHistory(p, pagination.limit)}
        onLimitChange={(l) => loadHistory(1, l)}
      />
    </Layout>
  );
}
