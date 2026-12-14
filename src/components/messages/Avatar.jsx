import React from "react";
import { COLORS } from "./constants";

export default function Avatar({ initials, admin = false, size = 42 }) {
  const palettes = {
    JM: ["#E5F0FF", "#1556A5"],
    SO: ["#FCE8EF", "#B42352"],
    MA: ["#FFF0D5", "#B66A00"],
  };

  const [background, foreground] = palettes[initials] || [
    "#E0F8EB",
    COLORS.green,
  ];

  return (
    <div
      className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 font-weight-bold"
      style={{
        width: size,
        height: size,
        minWidth: size,
        background: admin ? "#DDF8EB" : background,
        color: admin ? COLORS.greenDark : foreground,
        fontSize: 13,
      }}
    >
      {initials}
    </div>
  );
}
