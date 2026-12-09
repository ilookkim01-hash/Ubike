import {ArrowUpRight, RefreshCw} from 'lucide-react';
import type {CitySummary, YouBikeStation} from '../types/youbike';

interface CityOverviewProps {
  cities: CitySummary[];
  selectedCityCode: string;
  cityStations: YouBikeStation[];
  onSelectCity: (cityCode: string) => void;
  onJumpToDistrict: (district: string) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export default function CityOverview({
  cities,
  selectedCityCode,
  cityStations,
  onSelectCity,
  onJumpToDistrict,
  onRefresh,
  isRefreshing,
}: CityOverviewProps) {
  const activeCity = cities.find((c) => c.code === selectedCityCode);

  // Compute district breakdown for the currently selected city
  const districtMap = new Map<
    string,
    {
      district: string;
      stationCount: number;
      operatingCount: number;
      availableBikes: number;
      yb2: number;
      eyb: number;
      emptyDocks: number;
      totalDocks: number;
    }
  >();

  for (const s of cityStations) {
    const key = s.district || '其他';
    const entry = districtMap.get(key) ?? {
      district: key,
      stationCount: 0,
      operatingCount: 0,
      availableBikes: 0,
      yb2: 0,
      eyb: 0,
      emptyDocks: 0,
      totalDocks: 0,
    };
    entry.stationCount += 1;
    if (s.status === 1) {
      entry.operatingCount += 1;
      entry.availableBikes += s.availableBikes;
      entry.yb2 += s.yb2;
      entry.eyb += s.eyb;
      entry.emptyDocks += s.emptyDocks;
      entry.totalDocks += s.total;
    }
    districtMap.set(key, entry);
  }

  const districtRows = Array.from(districtMap.values()).sort(
    (a, b) => b.stationCount - a.stationCount
  );

  const cityTotals = districtRows.reduce(
    (acc, row) => {
      acc.stations += row.stationCount;
      acc.bikes += row.availableBikes;
      acc.eyb += row.eyb;
      acc.docks += row.emptyDocks;
      return acc;
    },
    {stations: 0, bikes: 0, eyb: 0, docks: 0}
  );

  const nationalTotals = cities.reduce(
    (acc, c) => {
      acc.stations += c.stationCount;
      acc.bikes += c.availableBikes;
      acc.eyb += c.eybBikes;
      acc.docks += c.emptyDocks;
      return acc;
    },
    {stations: 0, bikes: 0, eyb: 0, docks: 0}
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-8">
      {/* Header & City selector */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {activeCity ? `${activeCity.name} 即時營運總覽` : '全臺營運總覽'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            全臺共 {nationalTotals.stations.toLocaleString()} 處 YouBike 2.0 站點，可借{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {nationalTotals.bikes.toLocaleString()}
            </span>{' '}
            輛，空位{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {nationalTotals.docks.toLocaleString()}
            </span>{' '}
            個。
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <select
            aria-label="選擇縣市"
            value={selectedCityCode}
            onChange={(e) => onSelectCity(e.target.value)}
            className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-slate-900 cursor-pointer"
          >
            {cities.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.stationCount})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="min-h-[40px] px-4 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>更新數據</span>
          </button>
        </div>
      </div>

      {/* 4-column summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">城市站點總數</div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {cityTotals.stations.toLocaleString()}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">即時可借車輛</div>
          <div className="mt-2 font-mono text-3xl font-bold text-emerald-700 tabular-nums">
            {cityTotals.bikes.toLocaleString()}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">2.0E 電輔車可借</div>
          <div className="mt-2 font-mono text-3xl font-bold text-amber-700 tabular-nums">
            {cityTotals.eyb.toLocaleString()}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">即時可還空位</div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {cityTotals.docks.toLocaleString()}
          </div>
        </div>
      </div>

      {/* District table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">
            各行政區即時分佈
          </h2>
          <span className="text-xs text-slate-500">點擊行政區可直接於地圖檢視</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">行政區</th>
                <th className="py-3 px-4 text-right">站點數</th>
                <th className="py-3 px-4 text-right">可借車輛</th>
                <th className="py-3 px-4 text-right">2.0E 電輔</th>
                <th className="py-3 px-4 text-right">可還空位</th>
                <th className="py-3 px-5 w-44 hidden md:table-cell">車輛佔比</th>
                <th className="py-3 px-4 text-right w-20">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-sm">
              {districtRows.map((row) => {
                const ratio =
                  row.totalDocks > 0
                    ? Math.round((row.availableBikes / row.totalDocks) * 100)
                    : 0;
                return (
                  <tr
                    key={row.district}
                    onClick={() => onJumpToDistrict(row.district)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-5 font-semibold text-slate-900">
                      {row.district}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.stationCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {row.availableBikes.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                      {row.eyb.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                      {row.emptyDocks.toLocaleString()}
                    </td>
                    <td className="py-3 px-5 hidden md:table-cell">
                      <div className="flex items-center gap-2.5">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full"
                            style={{width: `${Math.min(100, ratio)}%`}}
                          />
                        </div>
                        <span className="font-mono text-xs tabular-nums text-slate-600 w-9 text-right">
                          {ratio}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-950 whitespace-nowrap">
                        地圖
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* National city comparison */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">全臺各縣市比較</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">縣市區域</th>
                <th className="py-3 px-4 text-right">站點數</th>
                <th className="py-3 px-4 text-right">可借車輛</th>
                <th className="py-3 px-4 text-right">2.0E 電輔</th>
                <th className="py-3 px-5 text-right">可還空位</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-sm">
              {cities.map((c) => (
                <tr
                  key={c.code}
                  onClick={() => onSelectCity(c.code)}
                  className={`cursor-pointer transition-colors ${
                    c.code === selectedCityCode
                      ? 'bg-amber-50/70'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-3 px-5 font-semibold text-slate-900">
                    {c.name}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {c.stationCount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                    {c.availableBikes.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                    {c.eybBikes.toLocaleString()}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-800">
                    {c.emptyDocks.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
