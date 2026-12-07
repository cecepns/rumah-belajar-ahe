import { NAMA_BULAN, formatRupiah } from './format';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function formatDateSlash(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function generateKuitansiBlob(pembayaran, settings = {}, namaPenerima = 'Admin Anak Hebat') {
  const width = 1000;
  const padX = 48;
  const contentRight = width - padX;
  const contentWidth = width - padX * 2;

  const namaLembaga = (settings.nama_lembaga || 'RUMAH BELAJAR ANAK HEBAT').toUpperCase();
  const alamatLembaga = settings.alamat_lembaga || 'Jln. Raya Tugaran No. 54 Cipanas - Cianjur, Jawa Barat';
  const waLembaga = settings.no_hp_lembaga || '0878-6836-5496';

  const namaBulan = pembayaran.bulan ? NAMA_BULAN[Number(pembayaran.bulan) - 1] : '';
  const jenisLabel = String(pembayaran.jenis_pembayaran || 'SPP').toUpperCase();
  const programLabel = pembayaran.nama_program ? ` - ${pembayaran.nama_program}` : '';
  const periodeLabel = namaBulan ? ` (${namaBulan} ${pembayaran.tahun || ''})` : '';
  const rincianText = `${jenisLabel}${programLabel}${periodeLabel}: ${formatRupiah(pembayaran.nominal)}`;
  const catatanText = pembayaran.keterangan
    ? `${pembayaran.keterangan} (${String(pembayaran.metode || 'transfer').toUpperCase()})`
    : `Pembayaran ${String(pembayaran.metode || 'transfer').toUpperCase()}`;

  // Pre-measure wrapped lines
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  mCtx.font = '500 21px "Courier New", Courier, monospace';
  const alamatLines = wrapText(mCtx, alamatLembaga, 580);
  const rincianLines = wrapText(mCtx, rincianText, contentWidth);
  const catatanLines = wrapText(mCtx, `Catatan: ${catatanText}`, contentWidth);

  const headerTop = 38;
  const headerBottom = Math.max(150, headerTop + 42 + alamatLines.length * 28 + 38);
  const metaY = headerBottom + 44;
  const metaRuleY = metaY + 24;
  const terimaY = metaRuleY + 46;
  const ortuY = terimaY + 42;
  const rincianTitleY = ortuY + 56;
  const rincianStartY = rincianTitleY + 34;
  const catatanStartY = rincianStartY + rincianLines.length * 30 + 22;
  const bottomBlockY = catatanStartY + catatanLines.length * 30 + 44;
  const totalBoxH = 82;
  const taglineY = bottomBlockY + totalBoxH + 64;
  const height = taglineY + 38;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Pure white kuitansi canvas + crisp border (no outer window frame)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, width - 3, height - 3);

  // Logo on top-left
  const logoSize = 92;
  try {
    const logoImg = await loadImage('/logo.jpeg');
    ctx.drawImage(logoImg, padX, headerTop, logoSize, logoSize);
  } catch {
    ctx.fillStyle = '#7C1248';
    ctx.fillRect(padX, headerTop, logoSize, logoSize);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AHE', padX + logoSize / 2, headerTop + 56);
  }

  // Centered Header Text
  const headerCenterX = width / 2 + 30;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#B91C1C';
  ctx.font = 'bold 31px "Courier New", Courier, monospace';
  ctx.fillText(namaLembaga, headerCenterX, headerTop + 30);

  ctx.fillStyle = '#334155';
  ctx.font = '500 20px "Courier New", Courier, monospace';
  alamatLines.forEach((line, i) => {
    ctx.fillText(line, headerCenterX, headerTop + 68 + i * 28);
  });
  ctx.fillText(`WA: ${waLembaga}`, headerCenterX, headerTop + 68 + alamatLines.length * 28 + 4);

  // Bold header rule
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padX, headerBottom);
  ctx.lineTo(contentRight, headerBottom);
  ctx.stroke();

  // Meta row (No Kuitansi & Tanggal)
  ctx.fillStyle = '#1E293B';
  ctx.font = '500 21px "Courier New", Courier, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`No: ${pembayaran.no_kuitansi || '-'}`, padX, metaY);

  ctx.textAlign = 'right';
  ctx.fillText(formatDateSlash(pembayaran.tanggal_bayar), contentRight, metaY);

  // Thin meta rule
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, metaRuleY);
  ctx.lineTo(contentRight, metaRuleY);
  ctx.stroke();

  // Helper for dotted row
  const drawDottedRow = (y, label, value, boldValue = false) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1E293B';
    ctx.font = '500 21px "Courier New", Courier, monospace';
    ctx.fillText(label, padX, y);

    const valX = padX + 246;
    ctx.font = boldValue
      ? 'bold 22px "Courier New", Courier, monospace'
      : '500 21px "Courier New", Courier, monospace';
    ctx.fillText(String(value || '-'), valX, y);

    ctx.save();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(valX, y + 8);
    ctx.lineTo(contentRight, y + 8);
    ctx.stroke();
    ctx.restore();
  };

  drawDottedRow(terimaY, 'Telah terima dari :', String(pembayaran.nama_siswa || '-').toUpperCase(), true);
  drawDottedRow(ortuY, 'Orang Tua / Wali  :', pembayaran.nama_ortu || '-', false);

  // Rincian Pembayaran
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 21px "Courier New", Courier, monospace';
  ctx.fillText('Rincian Pembayaran:', padX, rincianTitleY);

  ctx.fillStyle = '#1E293B';
  ctx.font = '500 21px "Courier New", Courier, monospace';
  rincianLines.forEach((line, i) => {
    ctx.fillText(line, padX, rincianStartY + i * 30);
  });

  catatanLines.forEach((line, i) => {
    ctx.fillText(line, padX, catatanStartY + i * 30);
  });

  // Total Box (Left)
  const totalBoxW = 490;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(padX, bottomBlockY, totalBoxW, totalBoxH);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(padX, bottomBlockY, totalBoxW, totalBoxH);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 29px "Courier New", Courier, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`TOTAL: ${formatRupiah(pembayaran.nominal)}`, padX + 24, bottomBlockY + 51);

  // Penerima Signature (Right)
  const sigCenterX = contentRight - 165;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.font = '500 20px "Courier New", Courier, monospace';
  ctx.fillText('Penerima,', sigCenterX, bottomBlockY + 20);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px "Courier New", Courier, monospace';
  ctx.fillText(`( ${namaPenerima} )`, sigCenterX, bottomBlockY + totalBoxH + 14);

  // Footer Tagline
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = 'italic 18px "Courier New", Courier, monospace';
  ctx.fillText('"Belajar Asyik, Hebat, dan Menyenangkan"', width / 2, taglineY);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Gagal membuat gambar kuitansi'));
    }, 'image/png');
  });
}

export async function downloadKuitansiImage(pembayaran, settings = {}, namaPenerima) {
  const blob = await generateKuitansiBlob(pembayaran, settings, namaPenerima);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Kuitansi-${pembayaran.no_kuitansi || 'AHE'}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyKuitansiImage(pembayaran, settings = {}, namaPenerima) {
  if (!navigator.clipboard?.write || typeof window.ClipboardItem === 'undefined') {
    throw new Error('Browser tidak mendukung salin gambar ke clipboard (gunakan HTTPS / localhost atau Download Gambar)');
  }
  const item = new window.ClipboardItem({
    'image/png': generateKuitansiBlob(pembayaran, settings, namaPenerima),
  });
  await navigator.clipboard.write([item]);
}
