(() => {
  const badge = document.getElementById("model-status-badge");
  const label = document.getElementById("model-status-label");
  if (!badge || !label) return;

  // Read existing monitoring results; never send inference requests from the homepage.
  const refreshMs = 3 * 60 * 1000;
  let lastRefresh = -Infinity;
  let inFlight = false;

  function render({ state, respondingCount, totalCount, averageLatency }) {
    badge.dataset.state = state;
    const latency = Number.isFinite(averageLatency) ? ` · ${(averageLatency / 1000).toFixed(1)}s avg` : "";
    let nextLabel = "Model status & latency";
    if (state === "up") nextLabel = `${respondingCount}/${totalCount} models up${latency}`;
    if (state === "degraded") nextLabel = `Model latency elevated${latency}`;
    if (state === "down") nextLabel = `${respondingCount}/${totalCount} models responding`;
    if (label.textContent !== nextLabel) label.textContent = nextLabel;
  }

  function readState(payload) {
    const data = payload?.data;
    if (payload?.success !== true || data?.enabled !== true || !Array.isArray(data.groups)) return { state: "unknown" };

    const models = data.groups.flatMap(group => Array.isArray(group?.models) ? group.models : []);
    const interval = Number.isFinite(data.intervalMs) && data.intervalMs > 0 ? data.intervalMs : refreshMs;
    const maxAge = Math.max(10 * 60 * 1000, 3 * interval);
    if (!models.length || models.some(model => {
      const age = Date.now() - Date.parse(model?.checkedAt);
      return !Number.isFinite(age) || age < -60_000 || age > maxAge;
    })) return { state: "unknown" };

    if (models.some(model => !["up", "degraded", "down"].includes(model.status))) return { state: "unknown" };
    const responding = models.filter(model => model.status === "up" || model.status === "degraded");
    const latencies = responding.map(model => model.latencyMs).filter(value => Number.isFinite(value) && value > 0);
    const averageLatency = latencies.length ? latencies.reduce((sum, value) => sum + value, 0) / latencies.length : null;
    const metrics = { respondingCount: responding.length, totalCount: models.length, averageLatency };
    if (models.some(model => model.status === "down")) return { state: "down", ...metrics };
    if (models.some(model => model.status === "degraded")) return { state: "degraded", ...metrics };
    return { state: "up", ...metrics };
  }

  async function refresh() {
    if (document.hidden || inFlight || Date.now() - lastRefresh < refreshMs) return;
    inFlight = true;
    lastRefresh = Date.now();
    try {
      const response = await fetch("/api/state-monitor/history", {
        credentials: "omit",
        signal: AbortSignal.timeout(6000)
      });
      const result = response.ok ? readState(await response.json()) : { state: "unknown" };
      render(result);
    } catch {
      render({ state: "unknown" });
    } finally {
      inFlight = false;
    }
  }

  refresh();
  window.setInterval(refresh, refreshMs);
  document.addEventListener("visibilitychange", refresh);
})();
