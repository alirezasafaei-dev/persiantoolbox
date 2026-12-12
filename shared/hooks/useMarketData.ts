'use client';

import { useState, useCallback, useRef } from 'react';

interface MarketData {
  timestamp: number;
  currencies: {
    [key: string]: {
      code: string;
      name: string;
      rate: number;
      change24h: number;
    };
  };
  gold: {
    pricePerGram: number;
    change24h: number;
  };
  crypto: {
    [key: string]: {
      symbol: string;
      name: string;
      priceUSD: number;
      change24h: number;
    };
  };
  sources: string[];
  freshness: 'live' | 'cached' | 'stale';
}

interface UseMarketDataResult {
  data: MarketData | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useMarketData(scope: 'full' | 'fx' = 'full'): UseMarketDataResult {
  const [data, setData] = useState<MarketData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pending = useRef(false);
  const fetchData = useCallback(async () => {
    if (pending.current) {
      return;
    }
    if (navigator.onLine === false) {
      setError('برای دریافت نرخ به اینترنت وصل شوید.');
      setData(null);
      return;
    }
    pending.current = true;
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(scope === 'fx' ? '/api/market?scope=fx' : '/api/market');
      if (!response.ok) {
        throw new Error('Failed to fetch market data');
      }

      const result = await response.json();
      if (result.ok && result.data) {
        setData(result.data);
      } else {
        throw new Error(result.error || 'Unknown error');
      }
    } catch {
      setData(null);
      setError('دریافت نرخ مرجع ممکن نشد. دوباره تلاش کنید.');
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }, [scope]);

  return { data, loading, error, refresh: fetchData };
}
