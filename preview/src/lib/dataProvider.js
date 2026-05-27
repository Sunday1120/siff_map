async function fetchJson(path) {
  const base = import.meta.env.BASE_URL || "./";
  const response = await fetch(`${base}${path}`.replace(/([^:]\/)\/+/g, "$1"));
  if (!response.ok) throw new Error(`无法加载 ${path}`);
  return response.json();
}

export async function loadStaticDataset() {
  const [cinemas, films, schedules, commuteMatrix, meta, report] = await Promise.all([
    fetchJson("data/cinemas.json"),
    fetchJson("data/films.json"),
    fetchJson("data/schedules.json"),
    fetchJson("data/commute-matrix.json"),
    fetchJson("data/dataset-meta.json"),
    fetchJson("data/import-report.json").catch(() => ({ errors: [], warnings: [] })),
  ]);
  return { cinemas, films, schedules, commuteMatrix, meta, report };
}
