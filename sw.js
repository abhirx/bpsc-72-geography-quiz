const CACHE_NAME = 'bpsc72-geo-quiz-hub-v4';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './data/fpg_ch01_discipline.js',
  './data/fpg_ch02_earth_origin.js',
  './data/fpg_ch03_interior.js',
  './data/fpg_ch04_oceans_continents.js',
  './data/fpg_ch05_geomorphic.js',
  './data/fpg_ch06_landforms.js',
  './data/fpg_ch07_atmosphere.js',
  './data/fpg_ch08_solar_heat.js',
  './data/fpg_ch09_circulation.js',
  './data/fpg_ch10_water_atm.js',
  './data/fpg_ch11_world_climate.js',
  './data/fpg_ch12_oceans.js',
  './data/fpg_ch13_ocean_movements.js',
  './data/fpg_ch14_biodiversity.js',
  './data/ipe_ch01_location.js',
  './data/ipe_ch02_physiography.js',
  './data/ipe_ch03_drainage.js',
  './data/ipe_ch04_climate.js',
  './data/ipe_ch05_vegetation.js',
  './data/ipe_ch06_hazards.js',
  './data/pyq_ch21_upsc_statement_traps.js',
  './data/pyq_ch22_india_mapping_lakes_soils.js',
  './data/pyq_ch23_bihar_special_geo.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(e.request, clone)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
