import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { io } from 'socket.io-client';
import { Crosshair, Wifi, WifiOff, Clock, Route } from 'lucide-react';
import type { Coordinates } from '../types';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000';

const agentIcon = L.divIcon({
  className: 'shramii-agent-marker',
  html: `<div class="shramii-pulse-dot" style="width:22px;height:22px;border-radius:9999px;background:#4f46e5;border:3px solid #ffffff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;">🛵</div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

const destinationIcon = L.divIcon({
  className: 'shramii-dest-marker',
  html: `<div style="width:18px;height:18px;border-radius:6px;background:#059669;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const AgentMarker = memo(function AgentMarker({
  lat,
  lng,
  updatedAt,
}: {
  lat: number;
  lng: number;
  updatedAt: string;
}) {
  return (
    <Marker position={[lat, lng]} icon={agentIcon}>
      <Popup>
        <div className="text-xs">
          <p className="font-semibold text-slate-900">Delivery Agent</p>
          <p className="text-slate-600">
            {lat.toFixed(4)}, {lng.toFixed(4)}
          </p>
          <p className="text-slate-400 mt-0.5">
            Updated {new Date(updatedAt).toLocaleTimeString()}
          </p>
        </div>
      </Popup>
    </Marker>
  );
});

function MapController({
  agentPos,
  destPos,
  followAgent,
}: {
  agentPos: [number, number];
  destPos: [number, number];
  followAgent: boolean;
}) {
  const map = useMap();
  const hasFitRef = useRef(false);

  useEffect(() => {
    if (!hasFitRef.current) {
      const bounds = L.latLngBounds([agentPos, destPos]);
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      hasFitRef.current = true;
    }
  }, [map, agentPos, destPos]);

  useEffect(() => {
    if (followAgent) {
      map.panTo(agentPos, { animate: true });
    }
  }, [map, agentPos, followAgent]);

  return null;
}

interface LiveTrackingMapProps {
  orderId: string;
  initialLocation: Coordinates;
  destinationLocation: Coordinates;
}

export function LiveTrackingMap({
  orderId,
  initialLocation,
  destinationLocation,
}: LiveTrackingMapProps) {
  const [location, setLocation] = useState<Coordinates>(initialLocation);
  const [trail, setTrail] = useState<[number, number][]>([
    [initialLocation.lat, initialLocation.lng],
  ]);
  const [followAgent, setFollowAgent] = useState(true);
  const [connectionState, setConnectionState] = useState<
    'connected' | 'reconnecting' | 'disconnected'
  >('reconnecting');

  useEffect(() => {
    setLocation(initialLocation);
    setTrail([[initialLocation.lat, initialLocation.lng]]);
  }, [initialLocation]);

  useEffect(() => {
    const socket = io(SOCKET_URL, {
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });

    socket.on('connect', () => {
      setConnectionState('connected');
      socket.emit('join:order', orderId);
    });

    socket.on('disconnect', () => {
      setConnectionState('disconnected');
    });

    socket.io.on('reconnect_attempt', () => {
      setConnectionState('reconnecting');
    });

    socket.on('order:location', (payload: Coordinates & { orderId: string }) => {
      if (payload.orderId === orderId) {
        setLocation({
          lat: payload.lat,
          lng: payload.lng,
          updatedAt: payload.updatedAt,
        });
        setTrail((prev) => [...prev.slice(-49), [payload.lat, payload.lng]]);
      }
    });

    return () => {
      socket.emit('leave:order', orderId);
      socket.disconnect();
    };
  }, [orderId]);

  const mapCenter = useMemo<[number, number]>(
    () => [initialLocation.lat, initialLocation.lng],
    [initialLocation.lat, initialLocation.lng]
  );

  const agentPos = useMemo<[number, number]>(
    () => [location.lat, location.lng],
    [location.lat, location.lng]
  );

  const destPos = useMemo<[number, number]>(
    () => [destinationLocation.lat, destinationLocation.lng],
    [destinationLocation.lat, destinationLocation.lng]
  );

  const distanceKm = useMemo(
    () =>
      haversineKm(
        location.lat,
        location.lng,
        destinationLocation.lat,
        destinationLocation.lng
      ),
    [location.lat, location.lng, destinationLocation.lat, destinationLocation.lng]
  );

  const etaMinutes = Math.max(1, Math.round((distanceKm / 25) * 60));

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
            <Route className="h-3.5 w-3.5 text-indigo-600" />
            {distanceKm.toFixed(2)} km left
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
            <Clock className="h-3.5 w-3.5 text-emerald-600" />
            ~{etaMinutes} min ETA
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFollowAgent((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium border transition-colors cursor-pointer ${
              followAgent
                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>{followAgent ? 'Following Agent' : 'Follow Agent'}</span>
          </button>

          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium ${
              connectionState === 'connected'
                ? 'bg-emerald-50 text-emerald-700'
                : connectionState === 'reconnecting'
                ? 'bg-amber-50 text-amber-700'
                : 'bg-red-50 text-red-700'
            }`}
          >
            {connectionState === 'connected' ? (
              <Wifi className="h-3 w-3" />
            ) : (
              <WifiOff className="h-3 w-3" />
            )}
            {connectionState === 'connected'
              ? 'Live'
              : connectionState === 'reconnecting'
              ? 'Reconnecting...'
              : 'Disconnected'}
          </span>
        </div>
      </div>

      <div className="h-80 w-full rounded-xl overflow-hidden border border-slate-200">
        <MapContainer center={mapCenter} zoom={13} className="h-full w-full">
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapController agentPos={agentPos} destPos={destPos} followAgent={followAgent} />
          {trail.length > 1 && (
            <Polyline
              positions={trail}
              pathOptions={{ color: '#4f46e5', weight: 4, opacity: 0.75 }}
            />
          )}
          <Polyline
            positions={[agentPos, destPos]}
            pathOptions={{ color: '#059669', weight: 3, dashArray: '6 8', opacity: 0.7 }}
          />
          <AgentMarker
            lat={location.lat}
            lng={location.lng}
            updatedAt={location.updatedAt}
          />
          <Marker position={destPos} icon={destinationIcon}>
            <Popup>Drop Destination</Popup>
          </Marker>
        </MapContainer>
      </div>
    </div>
  );
}
