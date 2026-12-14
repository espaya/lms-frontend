import React from "react";
import { COLORS, cardStyle, sectionHeading } from "./constants";

export default function MessageActionsCard({ onDelete }) {
  return (
    <div className="card mb-20" style={cardStyle}>
      <div className="card-body" style={{ padding: "28px 26px" }}>
        <h4
          className="mb-4 d-flex align-items-center"
          style={{ ...sectionHeading, gap: 12 }}
        >
          <i
            className="ri-flashlight-line"
            style={{
              color: COLORS.green,
              fontSize: 21,
            }}
          />
          Actions
        </h4>

        <a
          href="/admin/messages"
          className="btn btn-light w-100"
          style={{
            border: "1px solid #D4DCE6",
            borderRadius: 8,
            color: COLORS.dark,
            fontSize: 13,
            padding: "13px 16px",
            marginBottom: 14,
          }}
        >
          <i className="ri-arrow-left-line mr-2" />
          Back to messages
        </a>

        <button
          type="button"
          className="btn btn-outline-danger w-100"
          style={{
            borderRadius: 8,
            fontSize: 13,
            padding: "13px 16px",
          }}
          onClick={onDelete}
        >
          <i className="ri-delete-bin-line mr-2" />
          Delete message
        </button>
      </div>
    </div>
  );
}
