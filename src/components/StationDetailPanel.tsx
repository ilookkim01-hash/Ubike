import {Navigation, Star, X} from 'lucide-react';
import {
  formatDistance,
  formatTimeShort,
  getAvailabilityLabel,
  getAvailabilityLevel,
  type LookupMode,
  type YouBikeStation,
} from '../types/youbike';

interface StationDetailPanelProps {
  station: YouBikeStation;
  mode: LookupMode;
  isFavorite: boolean;
  onToggleFavorite: (stationId: string) => void;
  onClose: () => void;
}

export default function StationDetailPanel({
  station,
  mode,
  isFavorite,
  onToggleFavorite,
  onClose,
}: StationDetailPanelProps) {
  const level = getAvailabilityLevel(station, mode);
  const statusLabel = getAvailabilityLabel(level, mode);
  const distText = formatDistance(station.distanceMeters);
  const walkMinutes =
    station.distanceMeters !== undefined
      ? Math.max(1, Math.round(station.distanceMeters / 75))
      : null;

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lng}&travelmode=walking`;

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>{station.cityName}</span>
            <span aria-hidden="true">·</span>
            <span>{station.district}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">#{station.id}</span>
          </div>
          <h3 className="mt-1 text-base md:text-lg font-bold text-slate-900 truncate">
            {station.name}
          </h3>
          <p className="mt-0.5 text-xs md:text-sm text-slate-600 truncate">
            {station.address}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="關閉站點詳情"
          className="min-w-[40px] min-h-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-slate-900"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Availability breakdown with tabular numerals */}
      <div className="mt-4 grid grid-cols-3 divide-x divide-slate-200 border border-slate-200 rounded-lg bg-slate-50/70">
        <div className="px-3 py-2.5">
          <div className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
            2.0 一般車
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {station.status === 1 ? station.yb2 : '—'}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
            2.0E 電輔車
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
            {station.status === 1 ? station.eyb : '—'}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
            可還空位
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {station.status === 1 ? station.emptyDocks : '—'}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={`font-semibold ${
              level === 'plenty'
                ? 'text-emerald-700'
                : level === 'low'
                  ? 'text-amber-700'
                  : level === 'empty'
                    ? 'text-red-700'
                    : 'text-slate-600'
            }`}
          >
            {statusLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">總車柱 {station.total}</span>
          {distText && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                距離 {distText}
                {walkMinutes ? `（步行約 ${walkMinutes} 分鐘）` : ''}
              </span>
            </>
          )}
        </div>
        <span className="font-mono tabular-nums text-slate-500">
          更新 {formatTimeShort(station.updatedAt)}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => onToggleFavorite(station.id)}
          className={`flex-1 min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold border transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
            isFavorite
              ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
              : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Star className={`w-4 h-4 shrink-0 ${isFavorite ? 'fill-amber-500 text-amber-500' : ''}`} />
          <span>{isFavorite ? '已收藏站點' : '收藏常用站點'}</span>
        </button>

        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-slate-900"
        >
          <Navigation className="w-3.5 h-3.5 shrink-0" />
          <span>步行導航</span>
        </a>
      </div>
    </div>
  );
}
