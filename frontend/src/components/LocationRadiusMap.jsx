import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { Crosshair, LocateFixed, MapPin, Navigation, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { haversineDistance } from '@/utils/format';

// Fix Vite asset URLs for default Leaflet marker icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const DEFAULT_LAT = -6.7225;
const DEFAULT_LNG = 107.0436;

function parseCoord(val, fallback) {
  const num = Number(val);
  return Number.isFinite(num) && Math.abs(num) <= 180 && num !== 0 ? num : fallback;
}

export function LocationRadiusMap({
  lat,
  lng,
  radius = 150,
  gpsPoint = null,
  locating = false,
  onUseGps,
  onCheckMyPosition,
  onChangeLocation,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const gpsMarkerRef = useRef(null);
  const gpsAccuracyRef = useRef(null);
  const onChangeRef = useRef(onChangeLocation);

  onChangeRef.current = onChangeLocation;

  const targetLat = parseCoord(lat, DEFAULT_LAT);
  const targetLng = parseCoord(lng, DEFAULT_LNG);
  const radiusMeter = Math.max(10, Number(radius) || 150);

  const gpsDistance = useMemo(() => {
    if (!gpsPoint) return null;
    return haversineDistance(gpsPoint.lat, gpsPoint.lng, targetLat, targetLng);
  }, [gpsPoint, targetLat, targetLng]);

  const withinRadius = gpsDistance !== null && gpsDistance <= radiusMeter;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [targetLat, targetLng],
      zoom: 17,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([targetLat, targetLng], { draggable: true }).addTo(map);
    marker.bindPopup('<strong>Titik Pusat Bimbel</strong><br/>Geser marker untuk menyesuaikan lokasi.');

    const circle = L.circle([targetLat, targetLng], {
      radius: radiusMeter,
      color: '#7C1248',
      weight: 2,
      fillColor: '#7C1248',
      fillOpacity: 0.16,
    }).addTo(map);

    marker.on('drag', (e) => {
      const pos = e.target.getLatLng();
      circle.setLatLng(pos);
    });

    marker.on('dragend', (e) => {
      const pos = e.target.getLatLng();
      circle.setLatLng(pos);
      onChangeRef.current?.(pos.lat.toFixed(6), pos.lng.toFixed(6));
    });

    map.on('click', (e) => {
      const { lat: clickLat, lng: clickLng } = e.latlng;
      marker.setLatLng([clickLat, clickLng]);
      circle.setLatLng([clickLat, clickLng]);
      onChangeRef.current?.(clickLat.toFixed(6), clickLng.toFixed(6));
    });

    mapRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;

    const timer = setTimeout(() => {
      map.invalidateSize();
      if (circle.getBounds().isValid()) {
        map.fitBounds(circle.getBounds(), { padding: [36, 36], maxZoom: 18 });
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
      gpsMarkerRef.current = null;
      gpsAccuracyRef.current = null;
    };
  }, []);

  // Sync marker, circle, and pan when lat/lng/radius change externally
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    const circle = circleRef.current;
    if (!map || !marker || !circle) return;

    const currentPos = marker.getLatLng();
    const movedSignificantly =
      Math.abs(currentPos.lat - targetLat) > 0.00001 || Math.abs(currentPos.lng - targetLng) > 0.00001;

    marker.setLatLng([targetLat, targetLng]);
    circle.setLatLng([targetLat, targetLng]);
    circle.setRadius(radiusMeter);

    if (movedSignificantly) {
      map.setView([targetLat, targetLng], Math.max(map.getZoom(), 16), { animate: true });
    }
  }, [targetLat, targetLng, radiusMeter]);

  // Render optional current device GPS dot + accuracy circle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (gpsMarkerRef.current) {
      gpsMarkerRef.current.remove();
      gpsMarkerRef.current = null;
    }
    if (gpsAccuracyRef.current) {
      gpsAccuracyRef.current.remove();
      gpsAccuracyRef.current = null;
    }

    if (!gpsPoint) return;

    if (Number(gpsPoint.accuracy) > 0) {
      gpsAccuracyRef.current = L.circle([gpsPoint.lat, gpsPoint.lng], {
        radius: Number(gpsPoint.accuracy),
        color: '#0284c7',
        weight: 1,
        dashArray: '4 4',
        fillColor: '#38bdf8',
        fillOpacity: 0.1,
      }).addTo(map);
    }

    gpsMarkerRef.current = L.circleMarker([gpsPoint.lat, gpsPoint.lng], {
      radius: 8,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#0284c7',
      fillOpacity: 1,
    })
      .bindPopup(
        `<strong>Posisi GPS Anda Sekarang</strong><br/>Akurasi: ±${Math.round(gpsPoint.accuracy || 0)} m`
      )
      .addTo(map);
  }, [gpsPoint]);

  const handleFitRadius = () => {
    const map = mapRef.current;
    const circle = circleRef.current;
    if (!map || !circle) return;
    map.invalidateSize();
    if (circle.getBounds().isValid()) {
      map.fitBounds(circle.getBounds(), { padding: [40, 40], maxZoom: 18 });
    } else {
      map.setView([targetLat, targetLng], 17);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#7C1248]" />
            Peta Titik Lokasi &amp; Radius Absensi (Leaflet)
          </h3>
          <p className="text-xs text-slate-500">
            Klik <strong>Ambil GPS Saat Ini</strong>, lalu <strong>geser (drag) marker</strong> atau klik peta jika titik kurang akurat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={locating}
            onClick={onUseGps}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs"
          >
            {locating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <LocateFixed className="w-3.5 h-3.5" />}
            {locating ? 'Mengambil GPS...' : 'Ambil Lokasi GPS'}
          </button>
          <button
            type="button"
            disabled={locating}
            onClick={onCheckMyPosition}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 text-xs font-semibold"
          >
            <Navigation className="w-3.5 h-3.5" />
            Cek Jarak Posisi Saya
          </button>
          <button
            type="button"
            onClick={handleFitRadius}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-pink-50 hover:bg-pink-100 text-[#7C1248] text-xs font-semibold"
          >
            <Crosshair className="w-3.5 h-3.5" />
            Cek Area Radius
          </button>
        </div>
      </div>

      <div className="relative z-0 rounded-2xl overflow-hidden border border-slate-200 shadow-xs bg-slate-100">
        <div ref={containerRef} className="w-full h-80 sm:h-96" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#7C1248]/30 border-2 border-[#7C1248]" />
            Area Radius Absensi ({radiusMeter} m)
          </span>
          {gpsPoint && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-sky-600 border border-white shadow-xs" />
              Posisi GPS Anda (Akurasi ±{Math.round(gpsPoint.accuracy || 0)} m)
            </span>
          )}
        </div>

        {gpsDistance !== null && (
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold border ${
              withinRadius
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            {withinRadius ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
            {withinRadius
              ? `Masuk Radius (${gpsDistance} m / maks ${radiusMeter} m)`
              : `Di Luar Radius (${gpsDistance} m / maks ${radiusMeter} m)`}
          </span>
        )}
      </div>
    </div>
  );
}
