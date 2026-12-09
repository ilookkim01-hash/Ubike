import {useEffect, useRef} from 'react';
import L from 'leaflet';
import {Crosshair} from 'lucide-react';
import {
  getAvailabilityLevel,
  type LookupMode,
  type YouBikeStation,
} from '../types/youbike';

interface YouBikeMapProps {
  stations: YouBikeStation[];
  selectedStation: YouBikeStation | null;
  onSelectStation: (station: YouBikeStation) => void;
  mode: LookupMode;
  center: [number, number];
  zoom: number;
  userLocation: {lat: number; lng: number} | null;
  favoriteIds: Set<string>;
  onCenterUser: () => void;
}

const LEVEL_COLORS: Record<string, {bg: string; border: string; text: string}> = {
  plenty: {bg: '#16A34A', border: '#15803D', text: '#FFFFFF'},
  low: {bg: '#D97706', border: '#B45309', text: '#FFFFFF'},
  empty: {bg: '#DC2626', border: '#B91C1C', text: '#FFFFFF'},
  suspended: {bg: '#64748B', border: '#475569', text: '#FFFFFF'},
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function YouBikeMap({
  stations,
  selectedStation,
  onSelectStation,
  mode,
  center,
  zoom,
  userLocation,
  favoriteIds,
  onCenterUser,
}: YouBikeMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const canvasLayerRef = useRef<L.LayerGroup | null>(null);
  const pinLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const canvasRendererRef = useRef<L.Canvas | null>(null);

  const onSelectRef = useRef(onSelectStation);
  onSelectRef.current = onSelectStation;

  const stationsRef = useRef(stations);
  stationsRef.current = stations;

  const selectedRef = useRef(selectedStation);
  selectedRef.current = selectedStation;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const favoriteIdsRef = useRef(favoriteIds);
  favoriteIdsRef.current = favoriteIds;

  const renderMarkers = () => {
    const map = mapRef.current;
    const canvasLayer = canvasLayerRef.current;
    const pinLayer = pinLayerRef.current;
    const renderer = canvasRendererRef.current;
    if (!map || !canvasLayer || !pinLayer || !renderer) return;

    canvasLayer.clearLayers();
    pinLayer.clearLayers();

    const currentZoom = map.getZoom();
    const bounds = map.getBounds().pad(0.15);
    const list = stationsRef.current;
    const currentMode = modeRef.current;
    const currentSelected = selectedRef.current;
    const favs = favoriteIdsRef.current;

    const visibleInBounds: YouBikeStation[] = [];
    for (const s of list) {
      if (bounds.contains([s.lat, s.lng])) {
        visibleInBounds.push(s);
      }
    }

    // Use rich numeric pins when zoomed into neighborhood level OR when few stations are visible
    const showNumericPins = currentZoom >= 14 || visibleInBounds.length <= 90;

    if (!showNumericPins) {
      for (const s of list) {
        const level = getAvailabilityLevel(s, currentMode);
        const palette = LEVEL_COLORS[level];
        const isSelected = currentSelected?.id === s.id;
        const marker = L.circleMarker([s.lat, s.lng], {
          renderer,
          radius: isSelected ? 9 : 5.5,
          fillColor: palette.bg,
          color: isSelected ? '#0F172A' : '#FFFFFF',
          weight: isSelected ? 2.5 : 1.2,
          opacity: 1,
          fillOpacity: 0.92,
        });
        marker.on('click', () => onSelectRef.current(s));
        marker.bindTooltip(
          `${escapeHtml(s.name)} (${currentMode === 'rent' ? `可借 ${s.availableBikes}` : `空位 ${s.emptyDocks}`})`,
          {direction: 'top', offset: [0, -6]}
        );
        marker.addTo(canvasLayer);
      }

      // Always render selected station as a prominent pin even when zoomed out
      if (currentSelected) {
        addNumericPin(currentSelected, currentMode, true, favs.has(currentSelected.id), pinLayer);
      }
      return;
    }

    // When zoomed in, render numeric pins for visible stations (cap at 180 for smooth DOM performance)
    const pinCandidates = visibleInBounds.slice(0, 180);
    if (
      currentSelected &&
      !pinCandidates.some((s) => s.id === currentSelected.id)
    ) {
      pinCandidates.push(currentSelected);
    }

    for (const s of pinCandidates) {
      const isSelected = currentSelected?.id === s.id;
      addNumericPin(s, currentMode, isSelected, favs.has(s.id), pinLayer);
    }
  };

  const addNumericPin = (
    station: YouBikeStation,
    currentMode: LookupMode,
    isSelected: boolean,
    isFav: boolean,
    layer: L.LayerGroup
  ) => {
    const level = getAvailabilityLevel(station, currentMode);
    const palette = LEVEL_COLORS[level];
    const count = currentMode === 'rent' ? station.availableBikes : station.emptyDocks;
    const displayVal = station.status !== 1 ? '休' : String(count);
    const hasEyb = currentMode === 'rent' && station.eyb > 0 && station.status === 1;

    const ringStyle = isSelected
      ? 'box-shadow: 0 0 0 3px #0F172A, 0 6px 14px rgba(15,23,42,0.28); transform: scale(1.14);'
      : 'box-shadow: 0 2px 6px rgba(15,23,42,0.22);';

    const eybBadge = hasEyb
      ? `<span style="position:absolute;top:-5px;right:-5px;width:13px;height:13px;border-radius:9999px;background:#FACC15;color:#0F172A;font-size:9px;font-weight:800;display:flex;align-items:center;justify-content:center;border:1.5px solid #FFFFFF;">E</span>`
      : '';

    const favBadge = isFav
      ? `<span style="position:absolute;top:-5px;left:-5px;width:13px;height:13px;border-radius:9999px;background:#0F172A;color:#FACC15;font-size:9px;display:flex;align-items:center;justify-content:center;border:1.5px solid #FFFFFF;">★</span>`
      : '';

    const html = `
      <div style="position:relative;display:flex;flex-direction:column;align-items:center;cursor:pointer;">
        <div style="position:relative;min-width:30px;height:26px;padding:0 6px;border-radius:8px;background:${palette.bg};border:2px solid #FFFFFF;color:${palette.text};font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums;${ringStyle}">
          ${escapeHtml(displayVal)}
          ${eybBadge}
          ${favBadge}
        </div>
        <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:5px solid ${isSelected ? '#0F172A' : '#FFFFFF'};margin-top:-1px;"></div>
      </div>
    `;

    const icon = L.divIcon({
      className: 'youbike-div-icon',
      html,
      iconSize: [34, 32],
      iconAnchor: [17, 31],
    });

    const marker = L.marker([station.lat, station.lng], {
      icon,
      zIndexOffset: isSelected ? 1000 : isFav ? 500 : 0,
    });
    marker.on('click', () => onSelectRef.current(station));
    marker.bindTooltip(
      `${escapeHtml(station.name)} · 可借 ${station.availableBikes} / 空位 ${station.emptyDocks}`,
      {direction: 'top', offset: [0, -32]}
    );
    marker.addTo(layer);
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: false,
      preferCanvas: true,
    });

    L.control.zoom({position: 'topright'}).addTo(map);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    const renderer = L.canvas({padding: 0.5});
    const canvasLayer = L.layerGroup().addTo(map);
    const pinLayer = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    canvasRendererRef.current = renderer;
    canvasLayerRef.current = canvasLayer;
    pinLayerRef.current = pinLayer;
    userLayerRef.current = userLayer;

    map.on('moveend zoomend', renderMarkers);

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Re-render markers whenever data, mode, selection, or favorites change
  useEffect(() => {
    renderMarkers();
  }, [stations, selectedStation, mode, favoriteIds]);

  // Smooth pan/zoom when center & zoom props explicitly change
  const lastCenterRef = useRef<string>('');
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const key = `${center[0].toFixed(5)},${center[1].toFixed(5)},${zoom}`;
    if (key !== lastCenterRef.current) {
      lastCenterRef.current = key;
      map.flyTo(center, zoom, {duration: 0.55});
    }
  }, [center, zoom]);

  // Render user GPS location dot
  useEffect(() => {
    const userLayer = userLayerRef.current;
    if (!userLayer) return;
    userLayer.clearLayers();
    if (!userLocation) return;

    L.circle([userLocation.lat, userLocation.lng], {
      radius: 120,
      color: '#2563EB',
      fillColor: '#3B82F6',
      fillOpacity: 0.12,
      weight: 1,
    }).addTo(userLayer);

    L.circleMarker([userLocation.lat, userLocation.lng], {
      radius: 7,
      color: '#FFFFFF',
      fillColor: '#2563EB',
      fillOpacity: 1,
      weight: 2.5,
    })
      .bindTooltip('您的目前位置', {direction: 'top', offset: [0, -8]})
      .addTo(userLayer);
  }, [userLocation]);

  return (
    <div className="relative w-full h-full min-h-[360px]">
      <div ref={containerRef} className="w-full h-full" />

      {/* Clean inline legend without pill clutter */}
      <div className="pointer-events-auto absolute bottom-4 left-4 z-[400] bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-2 shadow-sm text-xs text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#16A34A] inline-block" aria-hidden="true" />
          充足 5+
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#D97706] inline-block" aria-hidden="true" />
          少數 1–4
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626] inline-block" aria-hidden="true" />
          {mode === 'rent' ? '無車 0' : '已滿 0'}
        </span>
        {mode === 'rent' && (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-slate-600">
            <span className="w-3.5 h-3.5 rounded-full bg-amber-300 text-slate-900 font-bold text-[9px] inline-flex items-center justify-center">
              E
            </span>
            含電輔車
          </span>
        )}
      </div>

      {/* Quick GPS recenter button on map */}
      <button
        type="button"
        onClick={onCenterUser}
        title="回到目前位置"
        aria-label="回到目前位置"
        className="absolute bottom-4 right-4 z-[400] min-w-[44px] min-h-[44px] px-3 py-2 bg-white border border-slate-200 rounded-lg shadow-sm text-slate-700 hover:text-slate-950 hover:bg-slate-50 transition-colors flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
      >
        <Crosshair className="w-4 h-4 text-amber-600 shrink-0" />
        <span className="hidden sm:inline">我的位置</span>
      </button>
    </div>
  );
}
