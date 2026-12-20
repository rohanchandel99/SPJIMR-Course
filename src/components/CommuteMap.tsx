import React, { useEffect, useRef } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation } from 'lucide-react';
import type { LatLng, RouteOption } from '../types/commute';

interface CommuteMapProps {
  origin: LatLng;
  destination: LatLng;
  originLabel: string;
  destinationLabel: string;
  activeRoute: RouteOption | null;
  hasMapsKey: boolean;
  quotaExceeded: boolean;
  heightClass?: string;
}

const MapOverlays: React.FC<{
  origin: LatLng;
  destination: LatLng;
  encodedPolyline?: string | null;
}> = ({ origin, destination, encodedPolyline }) => {
  const map = useMap();
  const geometryLib = useMapsLibrary('geometry');
  const coreLib = useMapsLibrary('core');
  const polylineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || !coreLib) return;

    const bounds = new coreLib.LatLngBounds();
    bounds.extend({ lat: origin.lat, lng: origin.lng });
    bounds.extend({ lat: destination.lat, lng: destination.lng });

    let path: Array<{ lat: number; lng: number }> = [origin, destination];
    let isEncoded = false;

    if (encodedPolyline && geometryLib?.encoding) {
      try {
        const decoded = geometryLib.encoding.decodePath(encodedPolyline);
        if (decoded && decoded.length > 1) {
          path = decoded.map((pt) => ({ lat: pt.lat(), lng: pt.lng() }));
          decoded.forEach((pt) => bounds.extend(pt));
          isEncoded = true;
        }
      } catch {
        // Fallback to direct connector
      }
    }

    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }

    const line = new google.maps.Polyline({
      path,
      geodesic: true,
      strokeColor: '#0F766E',
      strokeOpacity: isEncoded ? 0.9 : 0.65,
      strokeWeight: isEncoded ? 4 : 3,
      icons: isEncoded
        ? undefined
        : [
            {
              icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 3 },
              offset: '0',
              repeat: '16px',
            },
          ],
      map,
    });
    polylineRef.current = line;

    map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });

    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, [map, geometryLib, coreLib, origin.lat, origin.lng, destination.lat, destination.lng, encodedPolyline]);

  return null;
};

export const CommuteMap: React.FC<CommuteMapProps> = ({
  origin,
  destination,
  originLabel,
  destinationLabel,
  activeRoute,
  hasMapsKey,
  quotaExceeded,
  heightClass = 'h-[360px] lg:h-full lg:min-h-[380px]',
}) => {
  const center = {
    lat: (origin.lat + destination.lat) / 2,
    lng: (origin.lng + destination.lng) / 2,
  };

  if (!hasMapsKey || quotaExceeded) {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex flex-col items-center justify-center p-6 text-center`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:20px_20px] opacity-55" />
        <div className="relative z-10 max-w-sm bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="w-10 h-10 rounded-lg bg-teal-50 text-[#0F766E] flex items-center justify-center mx-auto mb-3">
            <Navigation className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900">
            {quotaExceeded ? 'Map tile quota reached' : 'Interactive route schematic'}
          </p>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            {quotaExceeded
              ? 'Google Maps demo quota is temporarily exhausted. Route calculations and live weather remain active.'
              : 'Configure VITE_GOOGLE_MAPS_API_KEY to display live interactive Google Maps tiles.'}
          </p>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-700 gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
              <span className="truncate font-medium">{originLabel}</span>
            </div>
            <span className="text-slate-400 shrink-0">→</span>
            <div className="flex items-center gap-1.5 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-slate-800 shrink-0" />
              <span className="truncate font-medium">{destinationLabel}</span>
            </div>
          </div>
          {activeRoute && (
            <p className="mt-2 text-[11px] font-mono tabular-nums text-slate-500">
              {activeRoute.distanceKm} km · {activeRoute.breakdown.totalWindowMin} min · {activeRoute.shortLabel}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass} rounded-xl border border-slate-200 overflow-hidden bg-slate-100`}>
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={center}
        defaultZoom={12}
        gestureHandling="greedy"
        disableDefaultUI={false}
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        className="w-full h-full"
      >
        <MapOverlays
          origin={origin}
          destination={destination}
          encodedPolyline={activeRoute?.encodedPolyline}
        />
        <AdvancedMarker position={origin} title={originLabel}>
          <Pin background="#0F766E" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
        </AdvancedMarker>
        <AdvancedMarker position={destination} title={destinationLabel}>
          <Pin background="#0F172A" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
        </AdvancedMarker>
      </GoogleMap>
      <div className="absolute top-3 left-3 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700 shadow-sm max-w-[85%] truncate">
        <span className="font-semibold text-slate-900">{originLabel}</span>
        <span className="mx-1.5 text-slate-400">→</span>
        <span className="font-semibold text-slate-900">{destinationLabel}</span>
        {activeRoute && (
          <>
            <span className="mx-1.5 text-slate-300">·</span>
            <span className="font-mono tabular-nums">{activeRoute.distanceKm} km</span>
          </>
        )}
      </div>
    </div>
  );
};
