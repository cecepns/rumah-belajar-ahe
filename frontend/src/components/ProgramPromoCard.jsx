import { useEffect, useMemo, useState } from 'react';
import { Users } from 'lucide-react';
import { formatRupiah } from '@/utils/format';
import { parseSkemaHarga } from '@/utils/options';

const DURASI_OPTIONS = [
  { key: 'bulan_1', months: 1, label: '1 Bln' },
  { key: 'bulan_3', months: 3, label: '3 Bln' },
  { key: 'bulan_6', months: 6, label: '6 Bln' },
  { key: 'bulan_12', months: 12, label: '12 Bln' },
];

export function ProgramPromoCard({ prog, onSelect }) {
  const skema = useMemo(() => parseSkemaHarga(prog.skema_harga), [prog.skema_harga]);
  const [selectedPertemuan, setSelectedPertemuan] = useState(() => skema[0]?.pertemuan || null);
  const [selectedDurasiKey, setSelectedDurasiKey] = useState('bulan_1');

  useEffect(() => {
    if (skema.length > 0 && !skema.some((s) => s.pertemuan === selectedPertemuan)) {
      setSelectedPertemuan(skema[0].pertemuan);
    }
  }, [skema, selectedPertemuan]);

  const activeRow = useMemo(
    () => skema.find((s) => s.pertemuan === selectedPertemuan) || skema[0] || null,
    [skema, selectedPertemuan]
  );

  const availableDurations = useMemo(() => {
    if (!activeRow) return [];
    return DURASI_OPTIONS.filter((d) => Number(activeRow[d.key]) > 0);
  }, [activeRow]);

  useEffect(() => {
    if (availableDurations.length > 0 && !availableDurations.some((d) => d.key === selectedDurasiKey)) {
      setSelectedDurasiKey(availableDurations[0].key);
    }
  }, [availableDurations, selectedDurasiKey]);

  const currentDurasiObj =
    availableDurations.find((d) => d.key === selectedDurasiKey) || availableDurations[0] || DURASI_OPTIONS[0];
  const sppNominal = activeRow ? Number(activeRow[currentDurasiObj.key]) || Number(prog.biaya_spp) : Number(prog.biaya_spp);
  const biayaDaftar = Number(prog.biaya_daftar) || 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-pink-50 text-[#7C1248] border border-pink-200">
            {prog.jenjang || 'TK-SD'}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
            <Users className="w-3.5 h-3.5" />
            Maks {prog.kapasitas_default} siswa
          </span>
        </div>

        <h4 className="text-base font-extrabold text-slate-900 leading-snug">{prog.nama_program}</h4>

        {prog.deskripsi && (
          <p className="text-xs text-slate-600 mt-2 leading-relaxed whitespace-pre-line">{prog.deskripsi}</p>
        )}

        {skema.length > 0 && (
          <div className="mt-3.5 pt-3 border-t border-slate-100 space-y-2.5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Pertemuan / Minggu
              </p>
              <div className="flex flex-wrap gap-1.5">
                {skema.map((s) => (
                  <button
                    key={s.pertemuan}
                    type="button"
                    onClick={() => setSelectedPertemuan(s.pertemuan)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      selectedPertemuan === s.pertemuan
                        ? 'bg-[#7C1248] text-white border-[#7C1248]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-pink-50'
                    }`}
                  >
                    {s.pertemuan}x / mgg
                  </button>
                ))}
              </div>
            </div>

            {availableDurations.length > 1 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Paket Pembayaran
                </p>
                <div className="flex flex-wrap gap-1">
                  {availableDurations.map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => setSelectedDurasiKey(d.key)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        currentDurasiObj.key === d.key
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-slate-100 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">Biaya Pendaftaran</span>
          <span className="font-bold text-slate-800 tabular-nums">{formatRupiah(biayaDaftar)}</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500 text-xs">
            {activeRow
              ? `SPP ${currentDurasiObj.months} Bln (${activeRow.pertemuan}x/mgg)`
              : 'SPP / Bulan'}
          </span>
          <span className="font-extrabold text-[#7C1248] tabular-nums">{formatRupiah(sppNominal)}</span>
        </div>
        <div className="flex items-center justify-between text-xs pt-1 border-t border-dashed border-slate-200">
          <span className="text-slate-500 font-semibold">Total Pembayaran Awal</span>
          <span className="font-extrabold text-slate-900 tabular-nums">{formatRupiah(biayaDaftar + sppNominal)}</span>
        </div>
        <button
          type="button"
          onClick={() =>
            onSelect(
              prog,
              activeRow ? `${activeRow.pertemuan}x Seminggu` : '',
              activeRow ? `${currentDurasiObj.months} Bulan` : ''
            )
          }
          className="w-full mt-2 py-2 px-3 rounded-xl bg-slate-900 hover:bg-[#7C1248] text-white text-xs font-bold transition-colors"
        >
          Pilih Program Ini
        </button>
      </div>
    </div>
  );
}
