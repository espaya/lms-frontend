// src/hooks/usePaginatedCache.js
import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { getCache, setCache, clearCachePrefix } from "../utils/cache";

export default function usePaginatedCache({
  cacheKeyPrefix, // e.g., 'admin_forms_cache'
  fetchFunction,  // A function that returns a promise resolving to { items, pagination }
}) {
  const [data, setData] = useState([]);
  const [pagination, setPagination] = useState({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: 10,
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const pageFromUrl = parseInt(searchParams.get("page"), 10) || 1;

  const handlePageChange = (page) => {
    setSearchParams({ page: String(page) });
  };

  const clearCache = () => {
    clearCachePrefix(cacheKeyPrefix);
  };

  const fetchData = async (page = 1, forceFetch = false) => {
    const cacheKey = `${cacheKeyPrefix}_${page}`;

    // 1. Check Cache
    if (!forceFetch) {
      const cachedData = getCache(cacheKey);
      if (cachedData) {
        setData(cachedData.items);
        setPagination(cachedData.pagination);
        setLoading(false);
        return;
      }
    }

    // 2. Fetch from API
    setLoading(true);
    setErrors({});

    try {
      // Call the passed-in fetch function
      const { items, pagination } = await fetchFunction(page);

      setData(items);
      setPagination(pagination);

      // 3. Save to Cache
      setCache(cacheKey, { items, pagination });

    } catch (err) {
      setErrors({ general: err.message || "Failed to fetch data" });
    } finally {
      setLoading(false);
    }
  };

  // Fetch on URL page change
  useEffect(() => {
    fetchData(pageFromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageFromUrl]);

  return {
    data,
    setData,
    pagination,
    errors,
    loading,
    pageFromUrl,
    handlePageChange,
    fetchData,
    clearCache,
  };
}