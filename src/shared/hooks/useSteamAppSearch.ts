import { useEffect, useState } from 'react';

const SEARCH_DEBOUNCE_MS = 350;

type SteamAppSearchState<Result> =
  | { status: 'idle' | 'loading' | 'empty' }
  | { status: 'ready'; results: Result[] }
  | { status: 'error'; message: string };

type SearchSteamApps<Result> = (query: string, signal?: AbortSignal) => Promise<Result[]>;

export function useSteamAppSearch<Result>(query: string, searchSteamApps: SearchSteamApps<Result>) {
  const normalizedQuery = query.trim();
  const [state, setState] = useState<SteamAppSearchState<Result>>({ status: 'idle' });
  const [retryGeneration, setRetryGeneration] = useState(0);

  const retry = () => setRetryGeneration((generation) => generation + 1);

  useEffect(() => {
    if (normalizedQuery.length < 2) {
      setState({ status: 'idle' });
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();
    setState({ status: 'loading' });

    const timer = window.setTimeout(async () => {
      try {
        const results = await searchSteamApps(normalizedQuery, controller.signal);
        if (cancelled) return;
        setState(results.length > 0 ? { status: 'ready', results } : { status: 'empty' });
      } catch (error: unknown) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : 'Steam application search failed.';
        setState({ status: 'error', message });
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [normalizedQuery, retryGeneration, searchSteamApps]);

  return { state, retry };
}
