import React from "react";
import InfoRow from "./InfoRow";
import { COLORS, cardStyle, sectionHeading } from "./constants";

export default function MessageInformationCard({ message }) {
  return (
    <div className="card mb-20" style={cardStyle}>
      <div className="card-body">
        <h4
          className="mb-3 d-flex align-items-center"
          style={{
            ...sectionHeading,
            gap: "12px",
          }}
        >
          <i
            className="ri-information-line"
            style={{
              color: COLORS.green,
              fontSize: 21,
            }}
          />
          <span>Message information</span>
        </h4>

        <div className="mt-2">
          <InfoRow label="Message ID">{message.id}</InfoRow>
          <InfoRow label="Category">{message.category}</InfoRow>

          <InfoRow label="Delivery status">
            <span
              className="badge rounded-pill d-inline-flex align-items-center"
              style={{
                background: COLORS.greenLight,
                color: COLORS.greenDark,
                fontSize: 12,
                fontWeight: 600,
                padding: "9px 16px",
                gap: "8px",
                lineHeight: 1.4,
              }}
            >
              <i
                className="ri-checkbox-circle-fill"
                style={{ fontSize: 15 }}
              />
              <span>{message.status || "—"}</span>
            </span>
          </InfoRow>

          <InfoRow label="Date created">{message.date}</InfoRow>
          <InfoRow label="Created by" last>
            {message.sender}
          </InfoRow>
        </div>
      </div>
    </div>
  );
}
