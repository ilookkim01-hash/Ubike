import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  Crosshair,
  List,
  Map as MapIcon,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import CityOverview from './components/CityOverview';
import FavoritesView from './components/FavoritesView';
import StationCard from './components/StationCard';
import StationDetailPanel from './components/StationDetailPanel';
import YouBikeMap from './components/YouBikeMap';
import {
  calculateDistanceMeters,
  type ActiveTab,
  type CitySummary,
  type LookupMode,
  type YouBikeStation,
} from './types/youbike';

const FAVORITES_STORAGE_KEY = 'youbike_favorites_v1';
const AUTO_REFRESH_MS = 30_000;
const LIST_PAGE_SIZE = 60;

function normalizeSearch(value: string): string {
  return value.trim().toLowerCase().replace(/台/g, '臺');
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('explore');
  const [mobilePane, setMobilePane] = useState<'list' | 'map'>('list');
  const [mode, setMode] = useState<LookupMode>('rent');

  const [cities, setCities] = useState<CitySummary[]>([]);
  const [selectedCity, setSelectedCity] = useState<string>('00');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);
  const [onlyEyb, setOnlyEyb] = useState<boolean>(false);

  const [stations, setStations] = useState<YouBikeStation[]>([]);
  const [favoriteStations, setFavoriteStations] = useState<YouBikeStation[]>([]);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);

  const [userLocation, setUserLocation] = useState<{lat: number; lng: number} | null>(null);
  const [isNearbyMode, setIsNearbyMode] = useState<boolean>(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const [mapCenter, setMapCenter] = useState<[number, number]>([25.0418, 121.5356]);
  const [mapZoom, setMapZoom] = useState<number>(13);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(null);
  const [visibleLimit, setVisibleLimit] = useState<number>(LIST_PAGE_SIZE);

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });

  const favoriteIdSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const toggleFavorite = useCallback((stationId: string) => {
    setFavoriteIds((prev) => {
      const exists = prev.includes(stationId);
      const next = exists ? prev.filter((id) => id !== stationId) : [...prev, stationId];
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  // Load city list once on mount
  const fetchCities = useCallback(async () => {
    try {
      const res = await fetch('/api/cities');
      if (!res.ok) throw new Error('無法載入縣市列表');
      const data = await res.json();
      if (Array.isArray(data.cities)) {
        setCities(data.cities);
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  // Load stations for active city or nearby GPS
  const fetchStations = useCallback(
    async (options?: {force?: boolean; silent?: boolean}) => {
      const force = options?.force ?? false;
      const silent = options?.silent ?? false;

      if (!silent) {
        setIsLoading((prev) => (stations.length === 0 ? true : prev));
      }
      setIsRefreshing(true);
      setErrorMessage(null);

      try {
        const params = new URLSearchParams();
        if (force) params.set('force', '1');

        if (isNearbyMode && userLocation) {
          params.set('lat', String(userLocation.lat));
          params.set('lng', String(userLocation.lng));
          params.set('radius', '3');
        } else {
          params.set('city', selectedCity);
        }

        const res = await fetch(`/api/stations?${params.toString()}`);
        if (!res.ok) {
          throw new Error('即時站點資料暫時無法取得');
        }
        const data = await res.json();
        setStations(Array.isArray(data.stations) ? data.stations : []);
        setLastFetchedAt(typeof data.fetchedAt === 'number' ? data.fetchedAt : Date.now());
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : '連線發生異常，請稍後再試'
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [isNearbyMode, selectedCity, stations.length, userLocation]
  );

  // Load favorite stations live data
  const fetchFavoriteStations = useCallback(async () => {
    if (favoriteIds.length === 0) {
      setFavoriteStations([]);
      return;
    }
    try {
      const params = new URLSearchParams({ids: favoriteIds.join(',')});
      const res = await fetch(`/api/stations?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.stations)
        ? (data.stations as YouBikeStation[])
        : [];
      if (userLocation) {
        setFavoriteStations(
          list.map((s) => ({
            ...s,
            distanceMeters: calculateDistanceMeters(
              userLocation.lat,
              userLocation.lng,
              s.lat,
              s.lng
            ),
          }))
        );
      } else {
        setFavoriteStations(list);
      }
    } catch (err) {
      console.error(err);
    }
  }, [favoriteIds, userLocation]);

  useEffect(() => {
    fetchCities();
  }, [fetchCities]);

  useEffect(() => {
    fetchStations();
  }, [selectedCity, isNearbyMode, userLocation]);

  useEffect(() => {
    fetchFavoriteStations();
  }, [fetchFavoriteStations]);

  // Auto-refresh every 30 seconds
  const fetchStationsRef = useRef(fetchStations);
  fetchStationsRef.current = fetchStations;
  const fetchFavRef = useRef(fetchFavoriteStations);
  fetchFavRef.current = fetchFavoriteStations;

  useEffect(() => {
    const timer = setInterval(() => {
      fetchStationsRef.current({silent: true});
      fetchFavRef.current();
    }, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  // Compute stations enriched with user distance if GPS is known
  const enrichedStations = useMemo(() => {
    if (!userLocation) return stations;
    return stations.map((s) =>
      s.distanceMeters !== undefined
        ? s
        : {
            ...s,
            distanceMeters: calculateDistanceMeters(
              userLocation.lat,
              userLocation.lng,
              s.lat,
              s.lng
            ),
          }
    );
  }, [stations, userLocation]);

  // Distinct districts for dropdown
  const districts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of enrichedStations) {
      const d = s.district || '其他';
      counts.set(d, (counts.get(d) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({name, count}))
      .sort((a, b) => b.count - a.count);
  }, [enrichedStations]);

  // Filtered and sorted stations for list & map
  const filteredStations = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    const filtered = enrichedStations.filter((s) => {
      if (selectedDistrict !== 'ALL' && s.district !== selectedDistrict) {
        return false;
      }
      if (onlyAvailable) {
        if (s.status !== 1) return false;
        const count = mode === 'rent' ? s.availableBikes : s.emptyDocks;
        if (count <= 0) return false;
      }
      if (onlyEyb && (s.status !== 1 || s.eyb <= 0)) {
        return false;
      }
      if (q) {
        const hay = normalizeSearch(`${s.name} ${s.district} ${s.address} ${s.id}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (userLocation) {
      return [...filtered].sort(
        (a, b) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity)
      );
    }

    return [...filtered].sort((a, b) => {
      const aVal =
        a.status !== 1 ? -1 : mode === 'rent' ? a.availableBikes : a.emptyDocks;
      const bVal =
        b.status !== 1 ? -1 : mode === 'rent' ? b.availableBikes : b.emptyDocks;
      return bVal - aVal;
    });
  }, [
    enrichedStations,
    mode,
    onlyAvailable,
    onlyEyb,
    searchQuery,
    selectedDistrict,
    userLocation,
  ]);

  const selectedStation = useMemo(() => {
    if (!selectedStationId) return null;
    return (
      enrichedStations.find((s) => s.id === selectedStationId) ??
      favoriteStations.find((s) => s.id === selectedStationId) ??
      null
    );
  }, [enrichedStations, favoriteStations, selectedStationId]);

  const summaryStats = useMemo(() => {
    let bikes = 0;
    let docks = 0;
    let eyb = 0;
    for (const s of filteredStations) {
      if (s.status === 1) {
        bikes += s.availableBikes;
        docks += s.emptyDocks;
        eyb += s.eyb;
      }
    }
    return {count: filteredStations.length, bikes, docks, eyb};
  }, [filteredStations]);

  const handleCityChange = (cityCode: string) => {
    setIsNearbyMode(false);
    setSelectedCity(cityCode);
    setSelectedDistrict('ALL');
    setSelectedStationId(null);
    setVisibleLimit(LIST_PAGE_SIZE);
    const meta = cities.find((c) => c.code === cityCode);
    if (meta) {
      setMapCenter([meta.lat, meta.lng]);
      setMapZoom(meta.zoom);
    }
  };

  const handleLocateUser = () => {
    setLocationNotice(null);
    if (!navigator.geolocation) {
      setLocationNotice('此瀏覽器不支援 GPS 定位功能。');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLoc = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(nextLoc);
        setIsNearbyMode(true);
        setSelectedDistrict('ALL');
        setVisibleLimit(LIST_PAGE_SIZE);
        setMapCenter([nextLoc.lat, nextLoc.lng]);
        setMapZoom(15);
        setActiveTab('explore');
        setMobilePane('map');
      },
      () => {
        setLocationNotice('無法取得定位權限，請確認瀏覽器位置授權或手動選擇縣市。');
      },
      {enableHighAccuracy: true, timeout: 8000, maximumAge: 30000}
    );
  };

  const handleSelectStation = (station: YouBikeStation) => {
    setSelectedStationId(station.id);
    setMapCenter([station.lat, station.lng]);
    setMapZoom(16);
    setMobilePane('map');
  };

  const handleOpenFavoriteOnMap = (station: YouBikeStation) => {
    setIsNearbyMode(false);
    setSelectedCity(station.cityCode);
    setSelectedDistrict('ALL');
    setSelectedStationId(station.id);
    setMapCenter([station.lat, station.lng]);
    setMapZoom(16);
    setActiveTab('explore');
    setMobilePane('map');
  };

  const handleJumpToDistrict = (district: string) => {
    setIsNearbyMode(false);
    setSelectedDistrict(district);
    setActiveTab('explore');
    setMobilePane('list');
    const first = stations.find((s) => s.district === district);
    if (first) {
      setMapCenter([first.lat, first.lng]);
      setMapZoom(14);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedDistrict('ALL');
    setOnlyAvailable(false);
    setOnlyEyb(false);
    setVisibleLimit(LIST_PAGE_SIZE);
  };

  const formattedLastUpdate = lastFetchedAt
    ? new Date(lastFetchedAt).toLocaleTimeString('zh-TW', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : '—';

  const displayedStations = filteredStations.slice(0, visibleLimit);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="h-14 sticky top-0 z-40 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sm:gap-8 shrink-0">
        {/* Zone 1: Single-element wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('explore')}
          className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded"
        >
          YouBike 即時查
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="主導覽"
          className="flex items-center gap-4 sm:gap-7 text-xs sm:text-sm font-medium h-full"
        >
          <button
            type="button"
            onClick={() => setActiveTab('explore')}
            className={`h-full flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
              activeTab === 'explore'
                ? 'border-amber-500 text-slate-950 font-semibold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            站點地圖
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('favorites')}
            className={`h-full flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
              activeTab === 'favorites'
                ? 'border-amber-500 text-slate-950 font-semibold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            常用站點
            {favoriteIds.length > 0 ? ` (${favoriteIds.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`h-full flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
              activeTab === 'overview'
                ? 'border-amber-500 text-slate-950 font-semibold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            城市總覽
          </button>
        </nav>

        {/* Zone 3: Single primary action CTA */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleLocateUser}
            className="min-h-[38px] sm:min-h-[40px] px-3 sm:px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <Crosshair className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="hidden sm:inline">定位附近站點</span>
            <span className="sm:hidden">附近</span>
          </button>
        </div>
      </header>

      {/* Non-intrusive geolocation fallback notice */}
      {locationNotice && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-3">
          <span>{locationNotice}</span>
          <button
            type="button"
            onClick={() => setLocationNotice(null)}
            aria-label="關閉提示"
            className="p-1 hover:bg-amber-100 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeTab === 'explore' && (
        <main className="flex-1 flex flex-col lg:flex-row lg:h-[calc(100vh-56px)] lg:overflow-hidden">
          {/* Mobile pane switcher (non-sticky so sticky cap stays <= 15%) */}
          <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-3">
            <div className="flex items-center p-1 bg-slate-100 rounded-lg flex-1">
              <button
                type="button"
                onClick={() => setMobilePane('list')}
                className={`flex-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  mobilePane === 'list'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>列表 ({summaryStats.count})</span>
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('map')}
                className={`flex-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  mobilePane === 'map'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>地圖檢視</span>
              </button>
            </div>
          </div>

          {/* Left Inspector Sidebar */}
          <aside
            className={`${
              mobilePane === 'list' ? 'flex' : 'hidden lg:flex'
            } w-full lg:w-[420px] xl:w-[440px] bg-white border-r border-slate-200 flex-col lg:h-full shrink-0`}
          >
            {/* Workspace Filter & Search Toolbar */}
            <div className="p-4 border-b border-slate-200 space-y-3 shrink-0">
              {/* Mode Segmented Control */}
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMode('rent')}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'rent'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  找車騎（看可借）
                </button>
                <button
                  type="button"
                  onClick={() => setMode('return')}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'return'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  找空位（看可還）
                </button>
              </div>

              {/* Search Input */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleLimit(LIST_PAGE_SIZE);
                  }}
                  placeholder="搜尋站點名稱、路段或行政區..."
                  aria-label="搜尋站點名稱、路段或行政區"
                  className="w-full min-h-[42px] pl-9 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-400 focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="清除搜尋"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* City + District dropdowns */}
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  aria-label="選擇縣市或範圍"
                  value={isNearbyMode ? 'NEARBY' : selectedCity}
                  onChange={(e) => {
                    if (e.target.value === 'NEARBY') {
                      handleLocateUser();
                    } else {
                      handleCityChange(e.target.value);
                    }
                  }}
                  className="min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:border-slate-400 focus:outline-none cursor-pointer"
                >
                  {userLocation && (
                    <option value="NEARBY">附近 3 公里內站點</option>
                  )}
                  {cities.length > 0 ? (
                    cities.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))
                  ) : (
                    <option value="00">臺北市</option>
                  )}
                </select>

                <select
                  aria-label="選擇行政區"
                  value={selectedDistrict}
                  onChange={(e) => {
                    setSelectedDistrict(e.target.value);
                    setVisibleLimit(LIST_PAGE_SIZE);
                  }}
                  className="min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:border-slate-400 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">全部行政區</option>
                  {districts.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({d.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* Quick filter buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOnlyAvailable((v) => !v)}
                    aria-pressed={onlyAvailable}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      onlyAvailable
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {mode === 'rent' ? '僅看有車' : '僅看有空位'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyEyb((v) => !v)}
                    aria-pressed={onlyEyb}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      onlyEyb
                        ? 'bg-amber-100 border-amber-400 text-amber-950 font-semibold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    含 2.0E 電輔
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => fetchStations({force: true})}
                  disabled={isRefreshing}
                  className="px-2 py-1 text-xs text-slate-600 hover:text-slate-950 flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`}
                  />
                  <span className="font-mono tabular-nums">{formattedLastUpdate}</span>
                </button>
              </div>

              {/* Unboxed inline metadata summary */}
              <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                <span>
                  共 <strong className="font-mono text-slate-800">{summaryStats.count}</strong> 站
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  可借{' '}
                  <strong className="font-mono text-emerald-700">
                    {summaryStats.bikes.toLocaleString()}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  空位{' '}
                  <strong className="font-mono text-slate-800">
                    {summaryStats.docks.toLocaleString()}
                  </strong>
                </span>
                {summaryStats.eyb > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      電輔{' '}
                      <strong className="font-mono text-amber-700">
                        {summaryStats.eyb.toLocaleString()}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Scrollable Station List */}
            <div className="flex-1 overflow-y-auto">
              {errorMessage ? (
                <div className="p-6 text-center">
                  <AlertCircle className="w-7 h-7 text-red-600 mx-auto" />
                  <p className="mt-2 text-sm font-medium text-slate-900">
                    {errorMessage}
                  </p>
                  <button
                    type="button"
                    onClick={() => fetchStations({force: true})}
                    className="mt-4 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    重新載入
                  </button>
                </div>
              ) : isLoading ? (
                <div className="divide-y divide-slate-200/80">
                  {Array.from({length: 7}).map((_, i) => (
                    <div key={i} className="px-4 py-4 animate-pulse flex justify-between gap-4">
                      <div className="space-y-2 flex-1">
                        <div className="h-4 bg-slate-200 rounded w-44" />
                        <div className="h-3 bg-slate-100 rounded w-60" />
                        <div className="h-3 bg-slate-100 rounded w-32" />
                      </div>
                      <div className="w-12 h-9 bg-slate-200 rounded" />
                    </div>
                  ))}
                </div>
              ) : filteredStations.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm font-semibold text-slate-900">
                    找不到符合條件的站點
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    嘗試更換關鍵字、切換縣市或放寬篩選條件。
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-4 px-4 py-2 bg-white border border-slate-300 text-xs font-semibold text-slate-800 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    清除篩選條件
                  </button>
                </div>
              ) : (
                <>
                  {displayedStations.map((station) => (
                    <StationCard
                      key={station.id}
                      station={station}
                      mode={mode}
                      isSelected={selectedStationId === station.id}
                      isFavorite={favoriteIdSet.has(station.id)}
                      onSelect={handleSelectStation}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                  {filteredStations.length > visibleLimit && (
                    <div className="p-4 text-center border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((n) => n + LIST_PAGE_SIZE)}
                        className="min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        顯示更多站點（尚餘 {filteredStations.length - visibleLimit} 站）
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>

          {/* Right Interactive Map Canvas */}
          <section
            className={`${
              mobilePane === 'map' ? 'flex' : 'hidden lg:flex'
            } flex-1 relative h-[calc(100vh-110px)] lg:h-full bg-slate-100`}
          >
            <YouBikeMap
              stations={filteredStations}
              selectedStation={selectedStation}
              onSelectStation={(station) => {
                setSelectedStationId(station.id);
              }}
              mode={mode}
              center={mapCenter}
              zoom={mapZoom}
              userLocation={userLocation}
              favoriteIds={favoriteIdSet}
              onCenterUser={handleLocateUser}
            />

            {selectedStation && (
              <div className="absolute bottom-16 lg:bottom-4 left-4 right-4 lg:left-auto lg:right-4 lg:w-[400px] z-[450]">
                <StationDetailPanel
                  station={selectedStation}
                  mode={mode}
                  isFavorite={favoriteIdSet.has(selectedStation.id)}
                  onToggleFavorite={toggleFavorite}
                  onClose={() => setSelectedStationId(null)}
                />
              </div>
            )}
          </section>
        </main>
      )}

      {activeTab === 'favorites' && (
        <main className="flex-1 overflow-y-auto">
          <FavoritesView
            stations={favoriteStations}
            mode={mode}
            onChangeMode={setMode}
            onOpenOnMap={handleOpenFavoriteOnMap}
            onToggleFavorite={toggleFavorite}
            onGoExplore={() => setActiveTab('explore')}
            onRefresh={fetchFavoriteStations}
            isLoading={isRefreshing}
          />
        </main>
      )}

      {activeTab === 'overview' && (
        <main className="flex-1 overflow-y-auto">
          <CityOverview
            cities={cities}
            selectedCityCode={selectedCity}
            cityStations={stations}
            onSelectCity={handleCityChange}
            onJumpToDistrict={handleJumpToDistrict}
            onRefresh={() => {
              fetchCities();
              fetchStations({force: true});
            }}
            isRefreshing={isRefreshing}
          />
        </main>
      )}
    </div>
  );
}
