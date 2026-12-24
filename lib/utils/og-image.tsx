export function SocialCard() {
  const pills = ["Expenses", "Watchlist", "Investments", "Books", "AI Agent"];

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundColor: "#F4F4F2",
        padding: "72px",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: "58px",
            height: "58px",
            gap: "8px",
          }}
        >
          <div style={{ display: "flex", gap: "8px" }}>
            <div style={{ display: "flex", width: "25px", height: "25px", borderRadius: "6px", backgroundColor: "#111111", border: "none" }} />
            <div style={{ display: "flex", width: "25px", height: "25px", borderRadius: "6px", backgroundColor: "#8EA690", border: "none" }} />
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <div style={{ display: "flex", width: "25px", height: "25px", borderRadius: "6px", backgroundColor: "#8EA690", border: "none" }} />
            <div style={{ display: "flex", width: "25px", height: "25px", borderRadius: "6px", backgroundColor: "#111111", border: "none" }} />
          </div>
        </div>
        <div style={{ display: "flex", fontSize: "32px", fontWeight: 700, color: "#111111", letterSpacing: "-1px" }}>
          Continuum Home
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: "72px", fontWeight: 800, color: "#111111", letterSpacing: "-3px", lineHeight: 1.05 }}>
          Everything personal,
        </div>
        <div style={{ display: "flex", fontSize: "72px", fontWeight: 800, color: "#5B7A67", letterSpacing: "-3px", lineHeight: 1.05 }}>
          connected.
        </div>
      </div>

      <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
        {pills.map((label) => (
          <div
            key={label}
            style={{
              display: "flex",
              fontSize: "26px",
              fontWeight: 600,
              color: "#111111",
              backgroundColor: "#ffffff",
              border: "2px solid #E2E5E1",
              borderRadius: "9999px",
              padding: "14px 30px",
            }}
          >
            {label}
          </div>
        ))}
      </div>
    </div>
  );
}
