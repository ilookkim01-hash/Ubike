import {MapPin, RefreshCw, Star} from 'lucide-react';
import {
  formatDistance,
  formatTimeShort,
  getAvailabilityLabel,
  getAvailabilityLevel,
  type LookupMode,
  type YouBikeStation,
} from '../types/youbike';

interface FavoritesViewProps {
  stations: YouBikeStation[];
  mode: LookupMode;
  onChangeMode: (mode: LookupMode) => void;
  onOpenOnMap: (station: YouBikeStation) => void;
  onToggleFavorite: (stationId: string) => void;
  onGoExplore: () => void;
  onRefresh: () => void;
  isLoading: boolean;
}

export default function FavoritesView({
  stations,
  mode,
  onChangeMode,
  onOpenOnMap,
  onToggleFavorite,
  onGoExplore,
  onRefresh,
  isLoading,
}: FavoritesViewProps) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            常用站點即時狀態
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            跨縣市追蹤您收藏的 YouBike 站點，隨時掌握可借車輛與可還空位。
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => onChangeMode('rent')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'rent'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              看可借
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('return')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'return'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              看空位
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="min-h-[38px] px-3.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>重新整理</span>
          </button>
        </div>
      </div>

      {stations.length === 0 && !isLoading ? (
        <div className="mt-10 bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Star className="w-8 h-8 text-slate-300 mx-auto" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            尚未收藏常用站點
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            在地圖或站點列表中點擊星號，即可將通勤常用的站點加入此清單，方便出門前快速查看。
          </p>
          <button
            type="button"
            onClick={onGoExplore}
            className="mt-5 min-h-[44px] px-5 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <MapPin className="w-4 h-4" />
            <span>瀏覽附近站點</span>
          </button>
        </div>
      ) : (
        <div className="mt-6 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
          {stations.map((s) => {
            const level = getAvailabilityLevel(s, mode);
            const statusLabel = getAvailabilityLabel(level, mode);
            const distText = formatDistance(s.distanceMeters);

            return (
              <div
                key={s.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{s.cityName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{s.district}</span>
                    {distText && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-700">
                          {distText}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      更新 {formatTimeShort(s.updatedAt)}
                    </span>
                  </div>
                  <h3 className="mt-1 text-base font-bold text-slate-900 truncate">
                    {s.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600 truncate">
                    {s.address}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0">
                  <div className="flex items-center gap-5 tabular-nums">
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">可借 (2.0/2.0E)</div>
                      <div className="font-mono text-lg font-bold text-slate-900">
                        {s.status === 1 ? s.availableBikes : '—'}
                        {s.eyb > 0 && s.status === 1 && (
                          <span className="ml-1 text-xs font-semibold text-amber-700">
                            ({s.yb2}/{s.eyb})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">可還空位</div>
                      <div className="font-mono text-lg font-bold text-emerald-700">
                        {s.status === 1 ? s.emptyDocks : '—'}
                      </div>
                    </div>

                    <div className="text-right min-w-[60px]">
                      <div className="text-[11px] text-slate-500">狀態</div>
                      <div
                        className={`text-xs font-semibold mt-1 ${
                          level === 'plenty'
                            ? 'text-emerald-700'
                            : level === 'low'
                              ? 'text-amber-700'
                              : level === 'empty'
                                ? 'text-red-700'
                                : 'text-slate-500'
                        }`}
                      >
                        {statusLabel}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenOnMap(s)}
                      className="min-h-[40px] px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      地圖定位
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(s.id)}
                      aria-label={`取消收藏 ${s.name}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-amber-500 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <Star className="w-4 h-4 fill-amber-500" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
