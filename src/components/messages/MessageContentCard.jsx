import React from "react";
import Avatar from "./Avatar";
import { COLORS, cardStyle } from "./constants";

export default function MessageContentCard({ message }) {
  return (
    <div className="card mb-20" style={cardStyle}>
      <div className="card-body" style={{ padding: "30px 28px" }}>
        <div
          className="d-flex justify-content-between align-items-center flex-wrap"
          style={{ gap: 14, marginBottom: 24 }}
        >
          <span
            className="badge rounded-pill px-3 py-2"
            style={{
              background: "#ECECFF",
              color: "#3738B9",
              fontSize: 11,
            }}
          >
            <i className="ri-megaphone-line mr-1" />
            {message.category}
          </span>

          <span
            className="badge rounded-pill px-3 py-2"
            style={{
              background: COLORS.greenLight,
              color: COLORS.greenDark,
              fontSize: 11,
            }}
          >
            <i className="ri-checkbox-circle-fill mr-1" />
            {message.status}
          </span>
        </div>

        <h4
          className="mb-4"
          style={{
            color: COLORS.dark,
            fontWeight: 700,
            fontSize: 21,
          }}
        >
          {message.subject}
        </h4>

        <div
          className="d-flex align-items-center"
          style={{ gap: 16, marginBottom: 24 }}
        >
          <Avatar initials="AD" admin size={48} />

          <div>
            <h6
              className="mb-0 font-weight-bold"
              style={{
                color: COLORS.dark,
                fontSize: 14,
              }}
            >
              {message.sender}
            </h6>
            <small className="text-muted">{message.date}</small>
          </div>
        </div>

        <div
          style={{
            whiteSpace: "pre-line",
            lineHeight: 1.95,
            fontSize: 14,
            color: "#26364D",
          }}
        >
          {message.content}
        </div>

        <div
          className="d-flex align-items-center flex-wrap"
          style={{
            borderTop: `1px solid ${COLORS.border}`,
            color: "#64748B",
            fontSize: 12,
            marginTop: 28,
            paddingTop: 20,
            gap: "12px 28px",
          }}
        >
          <span>
            <i className="ri-group-line mr-1" />
            {message.recipients} recipients
          </span>

          <span>
            <i className="ri-mail-line mr-1" />
            Message ID: {message.id}
          </span>
        </div>
      </div>
    </div>
  );
}
