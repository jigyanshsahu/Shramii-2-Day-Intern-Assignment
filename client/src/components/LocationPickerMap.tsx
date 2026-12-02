import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { LocateFixed, MapPin } from 'lucide-react';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

type PickMode = 'pickup' | 'drop';

const DEFAULT_CENTER: [number, number] = [12.9716, 77.5946];

const pickupPinIcon = L.divIcon({
  className: 'shramii-picker-pickup',
  html: `<div style="width:22px;height:22px;border-radius:9999px;background:#4f46e5;border:3px solid #ffffff;box-shadow:0 3px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:700;">P</div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

const dropPinIcon = L.divIcon({
  className: 'shramii-picker-drop',
  html: `<div style="width:22px;height:22px;border-radius:9999px;background:#059669;border:3px solid #ffffff;box-shadow:0 3px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:700;">D</div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  const fallback = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
      { signal: controller.signal, headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        road?: string;
        suburb?: string;
        neighbourhood?: string;
        city?: string;
      };
    };
    const parts = [
      data.address?.road,
      data.address?.neighbourhood || data.address?.suburb,
      data.address?.city,
    ].filter(Boolean);
    if (parts.length > 0) return parts.join(', ');
    return data.display_name?.split(',').slice(0, 3).join(',').trim() || fallback;
  } catch {
    return fallback;
  } finally {
    window.clearTimeout(timeout);
  }
}

function MapClickHandler({
  mode,
  onSelect,
}: {
  mode: PickMode;
  onSelect: (mode: PickMode, point: LatLngPoint) => void;
}) {
  useMapEvents({
    click(e) {
      onSelect(mode, {
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
}

function MapPanController({ focusPoint }: { focusPoint: LatLngPoint | null }) {
  const map = useMap();
  useEffect(() => {
    if (focusPoint) {
      map.panTo([focusPoint.lat, focusPoint.lng], { animate: true });
    }
  }, [map, focusPoint]);
  return null;
}

interface LocationPickerMapProps {
  pickup: LatLngPoint | null;
  drop: LatLngPoint | null;
  onChange: (type: PickMode, point: LatLngPoint) => void;
}

export function LocationPickerMap({ pickup, drop, onChange }: LocationPickerMapProps) {
  const [mode, setMode] = useState<PickMode>('pickup');
  const [focusPoint, setFocusPoint] = useState<LatLngPoint | null>(null);
  const [locating, setLocating] = useState(false);

  const handleSelect = useCallback(
    (targetMode: PickMode, point: LatLngPoint) => {
      onChange(targetMode, point);
      if (targetMode === 'pickup' && !drop) {
        setMode('drop');
      }
    },
    [drop, onChange]
  );

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setFocusPoint(point);
        handleSelect(mode, point);
        setLocating(false);
      },
      () => setLocating(false),
      { timeout: 5000 }
    );
  };

  const center = useMemo<[number, number]>(
    () => (pickup ? [pickup.lat, pickup.lng] : DEFAULT_CENTER),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
      <div className="p-2 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('pickup')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              mode === 'pickup'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <MapPin className="h-3 w-3" />
            <span>Set Pickup</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('drop')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              mode === 'drop'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <MapPin className="h-3 w-3" />
            <span>Set Drop</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locating}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          title="Use current GPS location"
        >
          <LocateFixed className="h-3 w-3" />
          <span>{locating ? 'Locating...' : 'My GPS'}</span>
        </button>
      </div>

      <div className="h-56 w-full relative">
        <MapContainer center={center} zoom={12} zoomControl={false} className="h-full w-full">
          <TileLayer
            attribution="&copy; OpenStreetMap &copy; CARTO"
            url={`https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${import.meta.env.VITE_CARTO_API_KEY ?? ''}`}
          />
          <MapClickHandler mode={mode} onSelect={handleSelect} />
          <MapPanController focusPoint={focusPoint} />

          {pickup && (
            <Marker
              position={[pickup.lat, pickup.lng]}
              icon={pickupPinIcon}
              draggable
              eventHandlers={{
                dragend(e) {
                  const latlng = (e.target as L.Marker).getLatLng();
                  handleSelect('pickup', {
                    lat: Number(latlng.lat.toFixed(6)),
                    lng: Number(latlng.lng.toFixed(6)),
                  });
                },
              }}
            >
              <Popup>Pickup (drag to adjust)</Popup>
            </Marker>
          )}

          {drop && (
            <Marker
              position={[drop.lat, drop.lng]}
              icon={dropPinIcon}
              draggable
              eventHandlers={{
                dragend(e) {
                  const latlng = (e.target as L.Marker).getLatLng();
                  handleSelect('drop', {
                    lat: Number(latlng.lat.toFixed(6)),
                    lng: Number(latlng.lng.toFixed(6)),
                  });
                },
              }}
            >
              <Popup>Drop (drag to adjust)</Popup>
            </Marker>
          )}

          {pickup && drop && (
            <Polyline
              positions={[
                [pickup.lat, pickup.lng],
                [drop.lat, drop.lng],
              ]}
              pathOptions={{ color: '#4f46e5', weight: 3, dashArray: '6 6', opacity: 0.75 }}
            />
          )}
        </MapContainer>
      </div>

      <p className="px-2.5 py-1.5 text-[11px] text-slate-500 bg-white border-t border-slate-200">
        Click map to place{' '}
        <span className="font-semibold text-slate-700">
          {mode === 'pickup' ? 'Pickup (P)' : 'Drop (D)'}
        </span>{' '}
        pin, or drag pins to adjust.
      </p>
    </div>
  );
}
