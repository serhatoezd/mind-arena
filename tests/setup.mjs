// Die Spiele laufen im Browser. Für die Tests reicht ein kleiner Ersatz für das, was beim Laden gebraucht wird.
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  },
});
