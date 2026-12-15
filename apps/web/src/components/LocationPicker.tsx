import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import type { LatLng } from '../types/domain';
import { Button } from './ui';

export const DEFAULT_CENTER: LatLng = { lat: 4.65, lng: -74.08 }; // Bogotá

function ClickHandler({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function Recenter({ point }: { point: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (point) map.setView([point.lat, point.lng], Math.max(map.getZoom(), 15));
  }, [point, map]);
  return null;
}

/**
 * Selector de ubicación: con el GPS del dispositivo (previo consentimiento del navegador)
 * o tocando el mapa. El punto se envía al backend y nunca se muestra a otros usuarios.
 */
export function LocationPicker({
  value,
  onChange,
  label = 'Ubicación',
  hint,
  error,
}: {
  value: LatLng | null;
  onChange: (p: LatLng) => void;
  label?: string;
  hint?: string;
  error?: string;
}) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [recenter, setRecenter] = useState<LatLng | null>(null);

  const useDevice = () => {
    if (!('geolocation' in navigator)) {
      setGeoError('Tu navegador no permite obtener la ubicación. Marca el punto en el mapa.');
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        onChange(p);
        setRecenter(p);
        setLocating(false);
      },
      () => {
        setGeoError('No pudimos obtener tu ubicación. Revisa el permiso o marca el punto en el mapa.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="row">
        <Button type="button" variant="secondary" size="sm" onClick={useDevice} loading={locating}>
          Usar mi ubicación actual
        </Button>
        <span className="small muted">{value ? 'Punto seleccionado ✓' : 'o toca el mapa para marcar el punto'}</span>
      </div>
      <div className="map-box" style={{ height: 260, borderRadius: 12, overflow: 'hidden', border: `1px solid ${error ? 'var(--danger)' : 'var(--line)'}` }}>
        <MapContainer center={[(value ?? DEFAULT_CENTER).lat, (value ?? DEFAULT_CENTER).lng]} zoom={value ? 15 : 12} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <ClickHandler onPick={onChange} />
          <Recenter point={recenter} />
          {value && <CircleMarker center={[value.lat, value.lng]} radius={10} pathOptions={{ color: '#076DF2', fillColor: '#076DF2', fillOpacity: 0.6 }} />}
        </MapContainer>
      </div>
      {hint && !error && !geoError && <span className="hint">{hint}</span>}
      {(error || geoError) && (
        <span className="error" role="alert">
          {error ?? geoError}
        </span>
      )}
    </div>
  );
}
