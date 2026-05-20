'use client';

import { MapContainer, TileLayer, Polygon, Marker, Popup, useMap, useMapEvents, Polyline } from 'react-leaflet';
import { useState, useEffect } from 'react';
import L from 'leaflet';

// Fix Leaflet default icon paths to avoid 404 for marker icons in Next.js
delete (L.Icon.Default.prototype as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const GRID_STEP = 0.00003378826;

// Component to handle map clicks and calculate snapped grid center
function MapEvents({ onLocationSelect }: { onLocationSelect: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      const { lat, lng } = e.latlng;
      // Snap to grid cell center
      const i = Math.floor((lat + 90) / GRID_STEP);
      const j = Math.floor((lng + 180) / GRID_STEP);
      const snappedLat = -90 + i * GRID_STEP + GRID_STEP / 2;
      const snappedLng = -180 + j * GRID_STEP + GRID_STEP / 2;
      onLocationSelect(snappedLat, snappedLng);
    },
  });
  return null;
}

// Component to handle dynamic map centering when selectedCoords changes
function ChangeView({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      // Zoom to 18 (which displays grid) if current zoom is lower
      map.setView(center, map.getZoom() < 18 ? 18 : map.getZoom());
    }
  }, [center, map]);
  return null;
}

// Component to draw the 3m grid lines when zoomed in
function GridLines() {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  const [bounds, setBounds] = useState(map.getBounds());

  useEffect(() => {
    const handleMapChange = () => {
      setZoom(map.getZoom());
      setBounds(map.getBounds());
    };
    
    map.on('zoomend', handleMapChange);
    map.on('moveend', handleMapChange);
    
    return () => {
      map.off('zoomend', handleMapChange);
      map.off('moveend', handleMapChange);
    };
  }, [map]);

  if (zoom < 18) {
    return null;
  }

  const south = bounds.getSouth();
  const north = bounds.getNorth();
  const west = bounds.getWest();
  const east = bounds.getEast();

  const i_min = Math.floor((south + 90) / GRID_STEP);
  const i_max = Math.ceil((north + 90) / GRID_STEP);
  const j_min = Math.floor((west + 180) / GRID_STEP);
  const j_max = Math.ceil((east + 180) / GRID_STEP);

  // Safety check to avoid rendering millions of lines and crashing the browser
  if (i_max - i_min > 120 || j_max - j_min > 120) {
    return null;
  }

  const lines = [];

  // Horizontal lines
  for (let i = i_min; i <= i_max; i++) {
    const lat = -90 + i * GRID_STEP;
    lines.push(
      <Polyline
        key={`h-${i}`}
        positions={[[lat, west], [lat, east]]}
        color="#cccccc"
        weight={0.5}
        opacity={0.4}
      />
    );
  }

  // Vertical lines
  for (let j = j_min; j <= j_max; j++) {
    const lng = -180 + j * GRID_STEP;
    lines.push(
      <Polyline
        key={`v-${j}`}
        positions={[[south, lng], [north, lng]]}
        color="#cccccc"
        weight={0.5}
        opacity={0.4}
      />
    );
  }

  return <>{lines}</>;
}

interface MapComponentProps {
  onLocationSelect: (lat: number, lng: number) => void;
  selectedCoords: [number, number] | null;
  words: string;
}

export default function MapComponent({ onLocationSelect, selectedCoords, words }: MapComponentProps) {
  const defaultPosition: [number, number] = [51.5074, -0.1278]; // London
  const centerPosition = selectedCoords || defaultPosition;

  // Calculate cell bounds for selectedCoords
  let polygonPositions: [number, number][] | null = null;
  if (selectedCoords) {
    const lat = selectedCoords[0];
    const lng = selectedCoords[1];
    const i = Math.floor((lat + 90) / GRID_STEP);
    const j = Math.floor((lng + 180) / GRID_STEP);
    
    const min_lat = -90 + i * GRID_STEP;
    const max_lat = -90 + (i + 1) * GRID_STEP;
    const min_lng = -180 + j * GRID_STEP;
    const max_lng = -180 + (j + 1) * GRID_STEP;
    
    polygonPositions = [
      [min_lat, min_lng],
      [min_lat, max_lng],
      [max_lat, max_lng],
      [max_lat, min_lng],
    ];
  }

  return (
    <MapContainer
      center={centerPosition}
      zoom={selectedCoords ? 18 : 13}
      style={{ height: '100%', width: '100%' }}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <MapEvents onLocationSelect={onLocationSelect} />
      {selectedCoords && <ChangeView center={selectedCoords} />}
      
      {polygonPositions && (
        <Polygon
          positions={polygonPositions}
          color="#e11d48"
          weight={2}
          fillColor="#e11d48"
          fillOpacity={0.25}
        />
      )}
      
      {selectedCoords && (
        <Marker position={selectedCoords}>
          <Popup>
            <div className="font-mono text-center p-1">
              <p className="font-bold text-rose-600 text-sm">{"/// "}{words}</p>
              <p className="text-xs text-gray-500 mt-1">
                {selectedCoords[0].toFixed(6)}, {selectedCoords[1].toFixed(6)}
              </p>
            </div>
          </Popup>
        </Marker>
      )}
      
      <GridLines />
    </MapContainer>
  );
}