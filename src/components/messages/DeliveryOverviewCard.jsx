import React from "react";
import { COLORS, cardStyle, sectionHeading } from "./constants";

export default function DeliveryOverviewCard({ replyCount, commentCount, recipients = 0 }) {
  return (
    <div className="card mb-20" style={cardStyle}>
      <div className="card-body" style={{ padding: "28px 26px" }}>
        <h4
          className="mb-4 d-flex align-items-center"
          style={{ ...sectionHeading, gap: 12 }}
        >
          <i
            className="ri-stack-line"
            style={{
              color: COLORS.green,
              fontSize: 21,
            }}
          />
          Delivery overview
        </h4>

        <div className="row" style={{ marginLeft: -8, marginRight: -8 }}>
          <div className="col-6 px-2">
            <div
              className="rounded h-100"
              style={{
                background: "#E6F8EF",
                padding: "20px 17px",
              }}
            >
              <i
                className="ri-group-line"
                style={{
                  color: COLORS.green,
                  fontSize: 29,
                }}
              />
              <h3
                className="font-weight-bold"
                style={{
                  color: COLORS.dark,
                  marginTop: 14,
                  marginBottom: 7,
                }}
              >
                {recipients}
              </h3>
              <small className="text-muted">Total recipients</small>
            </div>
          </div>

          <div className="col-6 px-2">
            <div
              className="rounded h-100"
              style={{
                background: COLORS.blueLight,
                padding: "20px 17px",
              }}
            >
              <i
                className="ri-chat-3-line"
                style={{
                  color: "#405EEA",
                  fontSize: 29,
                }}
              />
              <h3
                className="font-weight-bold"
                style={{
                  color: COLORS.dark,
                  marginTop: 14,
                  marginBottom: 7,
                }}
              >
                {replyCount}
              </h3>
              <small className="text-muted">Conversation replies</small>
            </div>
          </div>
        </div>

        <div
          className="d-flex justify-content-between align-items-center"
          style={{
            borderTop: `1px solid ${COLORS.border}`,
            fontSize: 13,
            marginTop: 22,
            paddingTop: 20,
          }}
        >
          <span className="text-muted">Top-level comments</span>
          <strong
            style={{
              fontSize: 17,
              color: COLORS.dark,
            }}
          >
            {commentCount}
          </strong>
        </div>
      </div>
    </div>
  );
}
