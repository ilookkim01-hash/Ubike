import {Star} from 'lucide-react';
import {
  formatDistance,
  getAvailabilityLabel,
  getAvailabilityLevel,
  type LookupMode,
  type YouBikeStation,
} from '../types/youbike';

interface StationCardProps {
  station: YouBikeStation;
  mode: LookupMode;
  isSelected: boolean;
  isFavorite: boolean;
  onSelect: (station: YouBikeStation) => void;
  onToggleFavorite: (stationId: string) => void;
}

const LEVEL_TEXT_CLASS: Record<string, string> = {
  plenty: 'text-emerald-700',
  low: 'text-amber-700',
  empty: 'text-red-700',
  suspended: 'text-slate-500',
};

const LEVEL_VALUE_CLASS: Record<string, string> = {
  plenty: 'text-emerald-600',
  low: 'text-amber-600',
  empty: 'text-red-600',
  suspended: 'text-slate-400',
};

export default function StationCard({
  station,
  mode,
  isSelected,
  isFavorite,
  onSelect,
  onToggleFavorite,
}: StationCardProps) {
  const level = getAvailabilityLevel(station, mode);
  const statusLabel = getAvailabilityLabel(level, mode);
  const primaryValue = mode === 'rent' ? station.availableBikes : station.emptyDocks;
  const primaryLabel = mode === 'rent' ? '可借' : '空位';
  const secondaryValue = mode === 'rent' ? station.emptyDocks : station.availableBikes;
  const secondaryLabel = mode === 'rent' ? '空位' : '可借';
  const distText = formatDistance(station.distanceMeters);

  return (
    <div
      className={`border-b border-slate-200/80 transition-colors ${
        isSelected ? 'bg-amber-50/75' : 'bg-white hover:bg-slate-50/90'
      }`}
    >
      <div className="flex items-stretch justify-between gap-3 px-4 py-3.5">
        <button
          type="button"
          onClick={() => onSelect(station)}
          className="flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-slate-900 truncate">
              {station.name}
            </h3>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
            <span>{station.district}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[200px]">{station.address}</span>
            {distText && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-700 font-medium">
                  {distText}
                </span>
              </>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className={`font-semibold ${LEVEL_TEXT_CLASS[level]}`}>
              {statusLabel}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              /
            </span>
            <span className="text-slate-600 tabular-nums">
              {secondaryLabel}{' '}
              <strong className="font-mono font-semibold text-slate-800">
                {secondaryValue}
              </strong>
            </span>
            {station.eyb > 0 && station.status === 1 && (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="text-amber-800 font-medium tabular-nums">
                  2.0E 電輔 {station.eyb}
                </span>
              </>
            )}
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelect(station)}
            className="text-right min-w-[54px] cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
            aria-label={`${station.name} ${primaryLabel} ${primaryValue}`}
          >
            <div className="text-[11px] font-medium text-slate-500">{primaryLabel}</div>
            <div
              className={`font-mono text-2xl font-bold leading-none tabular-nums mt-0.5 ${LEVEL_VALUE_CLASS[level]}`}
            >
              {station.status === 1 ? primaryValue : '—'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onToggleFavorite(station.id)}
            aria-label={isFavorite ? `取消收藏 ${station.name}` : `收藏 ${station.name}`}
            aria-pressed={isFavorite}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-amber-600 hover:bg-slate-100 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <Star
              className={`w-4 h-4 ${
                isFavorite ? 'fill-amber-500 text-amber-500' : ''
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
