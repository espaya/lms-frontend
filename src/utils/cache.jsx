// src/utils/cache.js

// Cache duration: 5 minutes (in milliseconds)
const CACHE_DURATION = 5 * 60 * 1000;

export const getCache = (key) => {
  const cachedData = sessionStorage.getItem(key);
  if (!cachedData) return null;

  const { data, timestamp } = JSON.parse(cachedData);
  if (Date.now() - timestamp > CACHE_DURATION) {
    sessionStorage.removeItem(key);
    return null; // Cache expired
  }
  return data;
};

export const setCache = (key, data) => {
  sessionStorage.setItem(
    key,
    JSON.stringify({
      data,
      timestamp: Date.now(),
    })
  );
};

export const clearCachePrefix = (prefix) => {
  Object.keys(sessionStorage).forEach((key) => {
    if (key.startsWith(prefix)) {
      sessionStorage.removeItem(key);
    }
  });
};