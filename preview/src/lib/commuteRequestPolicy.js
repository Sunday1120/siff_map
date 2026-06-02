export function isMockCommuteEntry(entry) {
  return entry?.rawStatus === "MOCK" || String(entry?.provider || "").startsWith("MOCK_");
}

export function shouldRequestCommuteEntry(matrix, { originCinemaCode, destCinemaCode, mode, replaceMock = false }) {
  const existing = matrix.find(
    (entry) =>
      entry.originCinemaCode === originCinemaCode &&
      entry.destCinemaCode === destCinemaCode &&
      entry.mode === mode,
  );
  if (!existing) return true;
  return replaceMock && isMockCommuteEntry(existing);
}

export function isRecoverableRouteMissingError(error) {
  return /无可用方案/.test(error?.message || "");
}

export function toMissingCommuteEntry({ originCinemaCode, destCinemaCode, mode, provider, error }) {
  return {
    originCinemaCode,
    destCinemaCode,
    mode,
    distanceM: null,
    durationS: null,
    provider,
    rawStatus: "MISSING",
    rawInfo: error?.message || "无可用方案",
    routeSummary: {},
    calculatedAt: new Date().toISOString(),
  };
}
