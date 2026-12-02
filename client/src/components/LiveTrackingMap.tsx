import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Crosshair, Wifi, WifiOff, Clock, Navigation } from 'lucide-react';
import { createAuthenticatedSocket } from '../api/socket';
import type { Coordinates } from '../types';

type ConnectionState = 'connected' | 'reconnecting' | 'disconnected';

function createAgentIcon(bearingDeg: number) {
  return L.divIcon({
    className: 'shramii-agent-marker',
    html: `<div class="shramii-pulse-dot" style="width:30px;height:30px;border-radius:9999px;background:#111827;border:3px solid #ffffff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,0.35);transform:rotate(${bearingDeg}deg);transition:transform 0.3s ease;">🛵</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

const pickupIcon = L.divIcon({
  className: 'shramii-pickup-marker',
  html: `<div style="width:16px;height:16px;border-radius:9999px;background:#4f46e5;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

const destinationIcon = L.divIcon({
  className: 'shramii-dest-marker',
  html: `<div style="display:flex;flex-direction:column;align-items:center;"><div style="width:22px;height:22px;border-radius:9999px;background:#059669;border:3px solid #ffffff;box-shadow:0 3px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:700;">★</div></div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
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

function computeBearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Smoothly glides the Leaflet marker via its ref without triggering 60fps React re-renders. */
const AgentMarker = memo(function AgentMarker({
  lat,
  lng,
  updatedAt,
}: {
  lat: number;
  lng: number;
  updatedAt: string;
}) {
  const markerRef = useRef<L.Marker | null>(null);
  const currentPosRef = useRef<[number, number]>([lat, lng]);
  const initialPos = useMemo<[number, number]>(() => [lat, lng], []); // eslint-disable-line react-hooks/exhaustive-deps
  const [bearing, setBearing] = useState(0);

  useEffect(() => {
    const startPos = currentPosRef.current;
    const endPos: [number, number] = [lat, lng];
    if (startPos[0] === endPos[0] && startPos[1] === endPos[1]) return;

    setBearing(Math.round(computeBearing(startPos[0], startPos[1], endPos[0], endPos[1])));

    const duration = 2600;
    const startTime = performance.now();
    let rafId = 0;

    const animate = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next: [number, number] = [
        startPos[0] + (endPos[0] - startPos[0]) * eased,
        startPos[1] + (endPos[1] - startPos[1]) * eased,
      ];
      currentPosRef.current = next;
      markerRef.current?.setLatLng(next);
      if (t < 1) {
        rafId = requestAnimationFrame(animate);
      }
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [lat, lng]);

  const icon = useMemo(() => createAgentIcon(bearing), [bearing]);

  return (
    <Marker ref={markerRef} position={initialPos} icon={icon}>
      <Popup>
        <div className="text-xs">
          <p className="font-semibold text-slate-900">Delivery Partner</p>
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
  orderId,
  agentPos,
  destPos,
  followAgent,
}: {
  orderId: string;
  agentPos: [number, number];
  destPos: [number, number];
  followAgent: boolean;
}) {
  const map = useMap();
  const fittedOrderRef = useRef<string | null>(null);

  useEffect(() => {
    if (fittedOrderRef.current !== orderId) {
      map.fitBounds(L.latLngBounds([agentPos, destPos]), { padding: [50, 50], maxZoom: 15 });
      fittedOrderRef.current = orderId;
    }
  }, [map, orderId, agentPos, destPos]);

  useEffect(() => {
    if (followAgent) {
      map.panTo(agentPos, { animate: true, duration: 0.8 });
    }
  }, [map, agentPos, followAgent]);

  return null;
}

const MapOverlayHeader = memo(function MapOverlayHeader({
  etaMinutes,
  distanceKm,
  isDelivered,
  connectionState,
}: {
  etaMinutes: number;
  distanceKm: number;
  isDelivered: boolean;
  connectionState: ConnectionState;
}) {
  const badgeStyle =
    connectionState === 'connected'
      ? 'bg-white/95 text-emerald-700'
      : connectionState === 'reconnecting'
      ? 'bg-amber-50/95 text-amber-700'
      : 'bg-red-50/95 text-red-700';

  return (
    <div className="absolute top-3 left-3 right-3 z-[1000] flex items-center justify-between pointer-events-none">
      <div className="pointer-events-auto bg-slate-900/95 backdrop-blur text-white px-3.5 py-2 rounded-xl shadow-lg flex items-center gap-2.5 text-xs">
        <Clock className="h-4 w-4 text-emerald-400 shrink-0" />
        {isDelivered ? (
          <span className="font-bold text-sm text-emerald-300">Delivered at destination</span>
        ) : (
          <div>
            <span className="font-bold text-sm">Arriving in {etaMinutes} min</span>
            <span className="text-slate-300 ml-2">• {distanceKm.toFixed(2)} km</span>
          </div>
        )}
      </div>

      <span
        className={`pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shadow-md backdrop-blur ${badgeStyle}`}
      >
        {connectionState === 'connected' ? (
          <Wifi className="h-3.5 w-3.5" />
        ) : (
          <WifiOff className="h-3.5 w-3.5" />
        )}
        {connectionState === 'connected'
          ? 'Live'
          : connectionState === 'reconnecting'
          ? 'Reconnecting'
          : 'Offline'}
      </span>
    </div>
  );
});

const RiderFooterCard = memo(function RiderFooterCard({
  agentName,
  isDelivered,
  followAgent,
  onToggleFollow,
}: {
  agentName?: string | null;
  isDelivered: boolean;
  followAgent: boolean;
  onToggleFollow: () => void;
}) {
  return (
    <div className="absolute bottom-3 left-3 right-3 z-[1000] bg-white/95 backdrop-blur rounded-xl p-3 shadow-lg border border-slate-200/80 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <div className="h-9 w-9 rounded-full bg-slate-900 text-white flex items-center justify-center text-base">
          <Navigation className="h-4 w-4 text-emerald-400" />
        </div>
        <div>
          <p className="text-xs font-bold text-slate-900">{agentName || 'Delivery Partner'}</p>
          <p className="text-[11px] text-slate-500">
            {isDelivered ? 'Order delivered' : 'On the way to drop location'}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onToggleFollow}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
          followAgent
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
        }`}
      >
        <Crosshair className="h-3.5 w-3.5" />
        <span>{followAgent ? 'Following' : 'Re-center'}</span>
      </button>
    </div>
  );
});

interface LiveTrackingMapProps {
  orderId: string;
  pickupLocation?: Coordinates;
  initialLocation: Coordinates;
  destinationLocation: Coordinates;
  agentName?: string | null;
  isDelivered?: boolean;
}

export function LiveTrackingMap({
  orderId,
  pickupLocation,
  initialLocation,
  destinationLocation,
  agentName,
  isDelivered = false,
}: LiveTrackingMapProps) {
  const [targetLocation, setTargetLocation] = useState<Coordinates>(initialLocation);
  const [trail, setTrail] = useState<[number, number][]>([
    [initialLocation.lat, initialLocation.lng],
  ]);
  const [followAgent, setFollowAgent] = useState(true);
  const [connectionState, setConnectionState] = useState<ConnectionState>('reconnecting');

  useEffect(() => {
    setTargetLocation(initialLocation);
    setTrail([[initialLocation.lat, initialLocation.lng]]);
  }, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const socket = createAuthenticatedSocket();

    socket.on('connect', () => {
      setConnectionState('connected');
      socket.emit('join:order', orderId);
    });
    socket.on('disconnect', () => setConnectionState('disconnected'));
    socket.io.on('reconnect_attempt', () => setConnectionState('reconnecting'));

    socket.on('order:location', (payload: Coordinates & { orderId: string }) => {
      if (payload.orderId !== orderId) return;
      setTargetLocation({ lat: payload.lat, lng: payload.lng, updatedAt: payload.updatedAt });
      setTrail((prev) => [...prev.slice(-49), [payload.lat, payload.lng]]);
    });

    return () => {
      socket.emit('leave:order', orderId);
      socket.disconnect();
    };
  }, [orderId]);

  const mapCenter = useMemo<[number, number]>(
    () => [initialLocation.lat, initialLocation.lng],
    [orderId] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const agentPos = useMemo<[number, number]>(
    () => [targetLocation.lat, targetLocation.lng],
    [targetLocation.lat, targetLocation.lng]
  );

  const pickupPos = useMemo<[number, number]>(
    () => [
      pickupLocation?.lat ?? initialLocation.lat,
      pickupLocation?.lng ?? initialLocation.lng,
    ],
    [pickupLocation?.lat, pickupLocation?.lng, initialLocation.lat, initialLocation.lng]
  );

  const destPos = useMemo<[number, number]>(
    () => [destinationLocation.lat, destinationLocation.lng],
    [destinationLocation.lat, destinationLocation.lng]
  );

  const distanceKm = useMemo(
    () =>
      haversineKm(
        targetLocation.lat,
        targetLocation.lng,
        destinationLocation.lat,
        destinationLocation.lng
      ),
    [targetLocation.lat, targetLocation.lng, destinationLocation.lat, destinationLocation.lng]
  );

  const etaMinutes = Math.max(1, Math.round((distanceKm / 25) * 60));

  return (
    <div className="relative h-96 w-full rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
      <MapOverlayHeader
        etaMinutes={etaMinutes}
        distanceKm={distanceKm}
        isDelivered={isDelivered}
        connectionState={connectionState}
      />

      <MapContainer center={mapCenter} zoom={14} zoomControl={false} className="h-full w-full">
        <TileLayer
          attribution="&copy; OpenStreetMap &copy; CARTO"
          url={`https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${import.meta.env.VITE_CARTO_API_KEY ?? ''}`}
        />
        <MapController
          orderId={orderId}
          agentPos={agentPos}
          destPos={destPos}
          followAgent={followAgent}
        />
        {trail.length > 1 && (
          <Polyline positions={trail} pathOptions={{ color: '#111827', weight: 4, opacity: 0.85 }} />
        )}
        <Polyline
          positions={[agentPos, destPos]}
          pathOptions={{ color: '#059669', weight: 3, dashArray: '6 8', opacity: 0.75 }}
        />
        <AgentMarker
          key={orderId}
          lat={targetLocation.lat}
          lng={targetLocation.lng}
          updatedAt={targetLocation.updatedAt}
        />
        <Marker position={pickupPos} icon={pickupIcon}>
          <Popup>Pickup Location</Popup>
        </Marker>
        <Marker position={destPos} icon={destinationIcon}>
          <Popup>Drop Destination</Popup>
        </Marker>
      </MapContainer>

      <RiderFooterCard
        agentName={agentName}
        isDelivered={isDelivered}
        followAgent={followAgent}
        onToggleFollow={() => setFollowAgent((v) => !v)}
      />
    </div>
  );
}
