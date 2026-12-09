import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RawYouBikeStation {
  area_code?: string;
  status?: number;
  station_no?: string;
  name_tw?: string;
  district_tw?: string;
  address_tw?: string;
  parking_spaces?: number;
  available_spaces?: number;
  available_spaces_detail?: {
    yb1?: number;
    yb2?: number;
    eyb?: number;
  };
  empty_spaces?: number;
  lat?: string | number;
  lng?: string | number;
  updated_at?: string;
  time?: string;
}

interface RawTaipeiStation {
  sno?: string;
  sna?: string;
  sarea?: string;
  ar?: string;
  mday?: string;
  updateTime?: string;
  act?: string;
  Quantity?: number;
  available_rent_bikes?: number;
  available_return_bikes?: number;
  latitude?: number;
  longitude?: number;
}

export interface NormalizedStation {
  id: string;
  cityCode: string;
  cityName: string;
  name: string;
  district: string;
  address: string;
  lat: number;
  lng: number;
  total: number;
  availableBikes: number;
  yb2: number;
  eyb: number;
  emptyDocks: number;
  status: number;
  updatedAt: string;
}

interface CityMeta {
  code: string;
  name: string;
  lat: number;
  lng: number;
  zoom: number;
}

const CITIES: CityMeta[] = [
  {code: '00', name: '臺北市', lat: 25.0418, lng: 121.5356, zoom: 13},
  {code: '05', name: '新北市', lat: 25.0124, lng: 121.4654, zoom: 13},
  {code: '07', name: '桃園市', lat: 24.9936, lng: 121.301, zoom: 13},
  {code: '09', name: '新竹市', lat: 24.8039, lng: 120.9647, zoom: 13},
  {code: '0B', name: '新竹縣', lat: 24.8387, lng: 121.0177, zoom: 13},
  {code: '10', name: '新竹科學園區', lat: 24.7819, lng: 121.0064, zoom: 14},
  {code: '0A', name: '苗栗縣', lat: 24.5602, lng: 120.8214, zoom: 12},
  {code: '01', name: '臺中市', lat: 24.1477, lng: 120.6736, zoom: 13},
  {code: '08', name: '嘉義市', lat: 23.4801, lng: 120.4491, zoom: 13},
  {code: '11', name: '嘉義縣', lat: 23.4589, lng: 120.2929, zoom: 12},
  {code: '13', name: '臺南市', lat: 22.9997, lng: 120.227, zoom: 13},
  {code: '12', name: '高雄市', lat: 22.6273, lng: 120.3014, zoom: 13},
  {code: '14', name: '屏東縣', lat: 22.6762, lng: 120.4929, zoom: 13},
  {code: '15', name: '臺東縣', lat: 22.7583, lng: 121.1444, zoom: 13},
];

const CITY_NAME_MAP = new Map<string, string>(CITIES.map((c) => [c.code, c.name]));

const YOUBIKE_ALL_URL = 'https://apis.youbike.com.tw/json/station-yb2.json';
const TAIPEI_FALLBACK_URL =
  'https://tcgbusfs.blob.core.windows.net/dotapp/youbike/v2/youbike_immediate.json';

const CACHE_TTL_MS = 25_000;
const MIN_MANUAL_REFRESH_MS = 5_000;

interface CacheState {
  stations: NormalizedStation[];
  fetchedAt: number;
  source: string;
}

let cache: CacheState | null = null;
let pendingFetch: Promise<CacheState> | null = null;

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/台/g, '臺');
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchStationsFromUpstream(): Promise<CacheState> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(YOUBIKE_ALL_URL, {
      signal: controller.signal,
      headers: {'User-Agent': 'YouBikeLookupApp/1.0'},
    });
    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`YouBike API status ${res.status}`);
    }

    const raw = (await res.json()) as RawYouBikeStation[];
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new Error('Empty payload from YouBike API');
    }

    const stations: NormalizedStation[] = [];
    for (const item of raw) {
      const lat = Number(item.lat);
      const lng = Number(item.lng);
      if (!item.station_no || Number.isNaN(lat) || Number.isNaN(lng)) continue;
      const cityCode = item.area_code ?? '00';
      const detail = item.available_spaces_detail;
      const yb2 = Number(detail?.yb2 ?? item.available_spaces ?? 0);
      const eyb = Number(detail?.eyb ?? 0);
      stations.push({
        id: String(item.station_no),
        cityCode,
        cityName: CITY_NAME_MAP.get(cityCode) ?? '其他地區',
        name: String(item.name_tw ?? ''),
        district: String(item.district_tw ?? ''),
        address: String(item.address_tw ?? ''),
        lat,
        lng,
        total: Number(item.parking_spaces ?? 0),
        availableBikes: Number(item.available_spaces ?? yb2 + eyb),
        yb2,
        eyb,
        emptyDocks: Number(item.empty_spaces ?? 0),
        status: Number(item.status ?? 1),
        updatedAt: String(item.time || item.updated_at || ''),
      });
    }

    return {
      stations,
      fetchedAt: Date.now(),
      source: 'youbike-national',
    };
  } catch (err) {
    console.warn('Primary YouBike API failed, falling back to Taipei Open Data:', err);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(TAIPEI_FALLBACK_URL, {signal: controller.signal});
    clearTimeout(timeout);
    if (!res.ok) {
      throw new Error(`Fallback API status ${res.status}`);
    }
    const raw = (await res.json()) as RawTaipeiStation[];
    const stations: NormalizedStation[] = [];
    for (const item of raw) {
      const lat = Number(item.latitude);
      const lng = Number(item.longitude);
      if (!item.sno || Number.isNaN(lat) || Number.isNaN(lng)) continue;
      const availableBikes = Number(item.available_rent_bikes ?? 0);
      stations.push({
        id: String(item.sno),
        cityCode: '00',
        cityName: '臺北市',
        name: String(item.sna ?? '').replace(/^YouBike2\.0_/, ''),
        district: String(item.sarea ?? ''),
        address: String(item.ar ?? ''),
        lat,
        lng,
        total: Number(item.Quantity ?? 0),
        availableBikes,
        yb2: availableBikes,
        eyb: 0,
        emptyDocks: Number(item.available_return_bikes ?? 0),
        status: item.act === '1' ? 1 : 2,
        updatedAt: String(item.mday || item.updateTime || ''),
      });
    }
    return {
      stations,
      fetchedAt: Date.now(),
      source: 'taipei-opendata',
    };
  }
}

async function getCachedStations(forceRefresh = false): Promise<CacheState> {
  const now = Date.now();
  if (cache) {
    const age = now - cache.fetchedAt;
    if (!forceRefresh && age < CACHE_TTL_MS) {
      return cache;
    }
    if (forceRefresh && age < MIN_MANUAL_REFRESH_MS) {
      return cache;
    }
  }

  if (!pendingFetch) {
    pendingFetch = fetchStationsFromUpstream()
      .then((nextState) => {
        cache = nextState;
        return nextState;
      })
      .finally(() => {
        pendingFetch = null;
      });
  }

  try {
    return await pendingFetch;
  } catch (error) {
    if (cache) {
      return cache;
    }
    throw error;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  app.get('/api/cities', async (_req, res) => {
    try {
      const data = await getCachedStations(false);
      const statsMap = new Map<
        string,
        {stationCount: number; availableBikes: number; eybBikes: number; emptyDocks: number}
      >();

      for (const s of data.stations) {
        const entry = statsMap.get(s.cityCode) ?? {
          stationCount: 0,
          availableBikes: 0,
          eybBikes: 0,
          emptyDocks: 0,
        };
        entry.stationCount += 1;
        if (s.status === 1) {
          entry.availableBikes += s.availableBikes;
          entry.eybBikes += s.eyb;
          entry.emptyDocks += s.emptyDocks;
        }
        statsMap.set(s.cityCode, entry);
      }

      const cities = CITIES.map((city) => ({
        ...city,
        ...(statsMap.get(city.code) ?? {
          stationCount: 0,
          availableBikes: 0,
          eybBikes: 0,
          emptyDocks: 0,
        }),
      })).filter((c) => c.stationCount > 0);

      res.json({
        fetchedAt: data.fetchedAt,
        totalStations: data.stations.length,
        cities,
      });
    } catch (error) {
      console.error('Failed to load cities:', error);
      res.status(502).json({error: '無法取得即時站點資料，請稍後重試。'});
    }
  });

  app.get('/api/stations', async (req, res) => {
    try {
      const force = req.query.force === '1';
      const data = await getCachedStations(force);

      const cityParam = typeof req.query.city === 'string' ? req.query.city.trim() : '';
      const qParam = typeof req.query.q === 'string' ? normalizeText(req.query.q) : '';
      const idsParam = typeof req.query.ids === 'string' ? req.query.ids.trim() : '';
      const latParam = req.query.lat ? Number(req.query.lat) : Number.NaN;
      const lngParam = req.query.lng ? Number(req.query.lng) : Number.NaN;
      const radiusParam = req.query.radius ? Number(req.query.radius) : 3;

      let result: Array<NormalizedStation & {distanceMeters?: number}> = [];

      if (idsParam) {
        const idSet = new Set(
          idsParam
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)
        );
        result = data.stations.filter((s) => idSet.has(s.id));
      } else if (!Number.isNaN(latParam) && !Number.isNaN(lngParam)) {
        const maxKm = Number.isNaN(radiusParam) ? 3 : Math.min(Math.max(radiusParam, 0.5), 15);
        for (const s of data.stations) {
          const distKm = haversineKm(latParam, lngParam, s.lat, s.lng);
          if (distKm <= maxKm) {
            result.push({
              ...s,
              distanceMeters: Math.round(distKm * 1000),
            });
          }
        }
        result.sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
        if (qParam) {
          result = result.filter(
            (s) =>
              normalizeText(s.name).includes(qParam) ||
              normalizeText(s.district).includes(qParam) ||
              normalizeText(s.address).includes(qParam)
          );
        }
      } else {
        let pool = data.stations;
        if (cityParam && cityParam !== 'ALL') {
          pool = pool.filter((s) => s.cityCode === cityParam);
        }
        if (qParam) {
          pool = pool.filter(
            (s) =>
              normalizeText(s.name).includes(qParam) ||
              normalizeText(s.district).includes(qParam) ||
              normalizeText(s.address).includes(qParam) ||
              normalizeText(s.cityName).includes(qParam) ||
              s.id.includes(qParam)
          );
          if (cityParam === 'ALL') {
            pool = pool.slice(0, 300);
          }
        } else if (cityParam === 'ALL') {
          pool = pool.slice(0, 400);
        }
        result = pool;
      }

      res.json({
        fetchedAt: data.fetchedAt,
        source: data.source,
        count: result.length,
        stations: result,
      });
    } catch (error) {
      console.error('Failed to load stations:', error);
      res.status(502).json({error: '即時站點連線失敗，請檢查網路或稍後再試。'});
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`YouBike server running on http://0.0.0.0:${port}`);
  });
}

startServer();
