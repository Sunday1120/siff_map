import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_COMMUTE_MODE, WATCHLIST_STORAGE_KEY } from "./core.js";

function emptyStorage() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    scheduleUids: [],
    preferredCommuteMode: DEFAULT_COMMUTE_MODE,
  };
}

function readStorage() {
  if (typeof localStorage === "undefined") return emptyStorage();
  try {
    const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return emptyStorage();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.scheduleUids)) return emptyStorage();
    return {
      version: 1,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      scheduleUids: [...new Set(parsed.scheduleUids)],
      preferredCommuteMode: parsed.preferredCommuteMode || DEFAULT_COMMUTE_MODE,
    };
  } catch (error) {
    console.warn("想看清单解析失败，已重置。", error);
    return emptyStorage();
  }
}

function writeStorage(value) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(value));
}

export function useWatchlist() {
  const [state, setState] = useState(() => emptyStorage());

  useEffect(() => {
    setState(readStorage());
  }, []);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === WATCHLIST_STORAGE_KEY) setState(readStorage());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const commit = useCallback((updater) => {
    setState((current) => {
      const next = {
        ...updater(current),
        updatedAt: new Date().toISOString(),
      };
      writeStorage(next);
      return next;
    });
  }, []);

  const add = useCallback((scheduleUid) => {
    commit((current) => ({ ...current, scheduleUids: [...new Set([...current.scheduleUids, scheduleUid])] }));
  }, [commit]);

  const remove = useCallback((scheduleUid) => {
    commit((current) => ({ ...current, scheduleUids: current.scheduleUids.filter((uid) => uid !== scheduleUid) }));
  }, [commit]);

  const toggle = useCallback((scheduleUid) => {
    commit((current) => {
      const exists = current.scheduleUids.includes(scheduleUid);
      return {
        ...current,
        scheduleUids: exists ? current.scheduleUids.filter((uid) => uid !== scheduleUid) : [...current.scheduleUids, scheduleUid],
      };
    });
  }, [commit]);

  const setPreferredCommuteMode = useCallback((mode) => {
    commit((current) => ({ ...current, preferredCommuteMode: mode }));
  }, [commit]);

  const uidSet = useMemo(() => new Set(state.scheduleUids), [state.scheduleUids]);

  return {
    scheduleUids: state.scheduleUids,
    preferredCommuteMode: state.preferredCommuteMode || DEFAULT_COMMUTE_MODE,
    uidSet,
    add,
    remove,
    toggle,
    setPreferredCommuteMode,
  };
}
