// BulkUp service worker — caches the app so it works offline at the gym.
const CACHE = 'bulkup-v3';
const ASSETS = [
  './', './index.html', './styles.css', './app.js', './data.js', './home-exercises.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './img/3_4_Sit-Up-0.jpg',
  './img/3_4_Sit-Up-1.jpg',
  './img/Clock_Push-Up-0.jpg',
  './img/Clock_Push-Up-1.jpg',
  './img/Cross-Body_Crunch-0.jpg',
  './img/Cross-Body_Crunch-1.jpg',
  './img/Crunches-0.jpg',
  './img/Crunches-1.jpg',
  './img/Flutter_Kicks-0.jpg',
  './img/Flutter_Kicks-1.jpg',
  './img/Frog_Sit-Ups-0.jpg',
  './img/Frog_Sit-Ups-1.jpg',
  './img/Incline_Push-Up-0.jpg',
  './img/Incline_Push-Up-1.jpg',
  './img/Jackknife_Sit-Up-0.jpg',
  './img/Jackknife_Sit-Up-1.jpg',
  './img/Mountain_Climbers-0.jpg',
  './img/Mountain_Climbers-1.jpg',
  './img/Plank-0.jpg',
  './img/Plank-1.jpg',
  './img/Plyo_Push-up-0.jpg',
  './img/Plyo_Push-up-1.jpg',
  './img/Push-Up_Wide-0.jpg',
  './img/Push-Up_Wide-1.jpg',
  './img/Push-Ups_-_Close_Triceps_Position-0.jpg',
  './img/Push-Ups_-_Close_Triceps_Position-1.jpg',
  './img/Push-Ups_With_Feet_Elevated-0.jpg',
  './img/Push-Ups_With_Feet_Elevated-1.jpg',
  './img/Push_Up_to_Side_Plank-0.jpg',
  './img/Push_Up_to_Side_Plank-1.jpg',
  './img/Pushups-0.jpg',
  './img/Pushups-1.jpg',
  './img/Reverse_Crunch-0.jpg',
  './img/Reverse_Crunch-1.jpg',
  './img/Side_Bridge-0.jpg',
  './img/Side_Bridge-1.jpg',
  './img/Single-Arm_Push-Up-0.jpg',
  './img/Single-Arm_Push-Up-1.jpg',
  './img/Sit-Up-0.jpg',
  './img/Sit-Up-1.jpg',
  './img/Tuck_Crunch-0.jpg',
  './img/Tuck_Crunch-1.jpg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first (so updates arrive when online), cache fallback (so it works offline).
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
