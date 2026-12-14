import React from "react";

export default function InfoRow({ label, children, last = false }) {
  return (
    <div
      className="d-flex justify-content-between align-items-center"
      style={{
        padding: "17px 0",
        minHeight: 58,
        borderBottom: last ? "none" : "1px solid #EDF0F4",
        gap: 15,
      }}
    >
      <span
        style={{
          color: "#8490A3",
          fontSize: 13,
          fontWeight: 400,
          flexShrink: 0,
        }}
      >
        {label}
      </span>

      <div
        className="text-right"
        style={{
          color: "#17243B",
          fontSize: 13,
          fontWeight: 600,
          lineHeight: 1.6,
        }}
      >
        {children}
      </div>
    </div>
  );
}
