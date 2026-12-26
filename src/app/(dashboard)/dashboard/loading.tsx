export default function DashboardLoading() {
  return (
    <div style={{ display: "grid", gap: 18 }} aria-busy="true" aria-label="Loading dashboard">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <div style={{ display: "grid", gap: 10 }}>
          <div className="skeleton-box" style={{ width: 132, height: 24, borderRadius: 99 }} />
          <div className="skeleton-box" style={{ width: 290, height: 34, borderRadius: 10 }} />
          <div className="skeleton-box" style={{ width: 240, height: 16, borderRadius: 8 }} />
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <div className="skeleton-box" style={{ width: 138, height: 38, borderRadius: 99 }} />
          <div className="skeleton-box" style={{ width: 132, height: 38, borderRadius: 99 }} />
        </div>
      </div>

      <div className="metrics-grid">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="skeleton-box" style={{ height: 108, borderRadius: 17 }} />
        ))}
      </div>

      <div className="bento-grid">
        <div className="skeleton-box col-span-5" style={{ height: 230, borderRadius: 20 }} />
        <div className="skeleton-box col-span-4" style={{ height: 230, borderRadius: 18 }} />
        <div className="skeleton-box col-span-3" style={{ height: 230, borderRadius: 18 }} />
      </div>

      <div className="bento-grid">
        <div className="skeleton-box col-span-8" style={{ height: 330, borderRadius: 18 }} />
        <div className="skeleton-box col-span-4" style={{ height: 330, borderRadius: 18 }} />
      </div>
    </div>
  );
}
