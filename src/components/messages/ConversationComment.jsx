import React from "react";
import Avatar from "./Avatar";
import { COLORS } from "./constants";

export default function ConversationComment({
  comment,
  activeReply,
  setActiveReply,
  replyText,
  setReplyText,
  onSubmitReply,
  onLoadChildren,
  loadingChildrenId = null,
}) {
  const isReplying = activeReply === comment.id;

  return (
    <div className="d-flex align-items-start" style={{ gap: 18 }}>
      {/* USER AVATAR */}
      <div style={{ flex: "0 0 46px", width: 46, paddingTop: 2 }}>
        <Avatar initials={comment.initials} admin={comment.admin} size={46} />
      </div>

      {/* COMMENT CONTENT */}
      <div className="flex-grow-1" style={{ minWidth: 0, width: "100%" }}>
        {/* AUTHOR DETAILS AND TIMESTAMP */}
        <div
          className="d-flex justify-content-between align-items-center flex-wrap"
          style={{ gap: "10px 16px", marginBottom: 14 }}
        >
          <div className="d-flex align-items-center flex-wrap" style={{ gap: 10 }}>
            <strong
              style={{
                color: COLORS.dark,
                fontSize: 14,
                fontWeight: 700,
                lineHeight: 1.5,
              }}
            >
              {comment.sender}
            </strong>

            <span
              className="badge rounded-pill"
              style={{
                background: "#EDF3FC",
                color: "#385579",
                fontSize: 10,
                fontWeight: 600,
                padding: "6px 11px",
                lineHeight: 1.4,
              }}
            >
              {comment.role}
            </span>

            {comment.admin && (
              <span
                className="badge rounded-pill d-inline-flex align-items-center"
                style={{
                  background: COLORS.greenLight,
                  color: COLORS.greenDark,
                  fontSize: 10,
                  fontWeight: 600,
                  padding: "6px 11px",
                  gap: 6,
                  lineHeight: 1.4,
                }}
              >
                <i className="ri-checkbox-circle-fill" />
                Official
              </span>
            )}
          </div>

          <small
            className="text-muted"
            style={{ fontSize: 11, lineHeight: 1.5, whiteSpace: "nowrap" }}
          >
            {comment.date}
          </small>
        </div>

        {/* MESSAGE BUBBLE */}
        <div
          style={{
            background: comment.admin ? "#E5F7EF" : "#F0F3F7",
            color: "#26364D",
            fontSize: 13,
            lineHeight: 1.9,
            padding: "20px 24px",
            borderRadius: 12,
            whiteSpace: "pre-line",
            overflowWrap: "anywhere",
            width: "100%",
          }}
        >
          {comment.message}
        </div>

        {/* REPLY ACTIONS */}
        <div
          className="d-flex align-items-center flex-wrap"
          style={{ gap: 20, marginTop: 14 }}
        >
          <button
            type="button"
            className="btn btn-link p-0 text-decoration-none font-weight-bold"
            style={{
              color: COLORS.green,
              fontSize: 12,
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
            }}
            onClick={() => {
              setActiveReply(isReplying ? null : comment.id);
              setReplyText("");
            }}
          >
            <i className="ri-reply-line" />
            {isReplying ? "Cancel" : "Reply"}
          </button>

          {(comment.replies_count > 0 || comment.replies?.length > 0) && (
            <button
              type="button"
              className="btn btn-link p-0 text-decoration-none"
              style={{ color: "#8490A3", fontSize: 11, display: "inline-flex", alignItems: "center", gap: 7 }}
              onClick={() => onLoadChildren?.(comment)}
              disabled={loadingChildrenId === comment.id}
            >
              <i className="ri-chat-3-line" />
              {loadingChildrenId === comment.id ? "Loading replies..." : `${comment.replies_count ?? comment.replies?.length ?? 0} ${((comment.replies_count ?? comment.replies?.length ?? 0) === 1) ? "reply" : "replies"}`}
              {comment.has_more_replies ? " · Load more" : comment.replies?.length ? " · Refresh" : " · View"}
            </button>
          )}
        </div>

        {/* INDIVIDUAL REPLY FORM */}
        {isReplying && (
          <form
            className="rounded"
            style={{
              background: "#F8FAF9",
              border: `1px solid ${COLORS.border}`,
              padding: 22,
              marginTop: 18,
            }}
            onSubmit={(e) => {
              e.preventDefault();
              onSubmitReply(comment.id);
            }}
          >
            <div style={{ marginBottom: 14 }}>
              <strong style={{ fontSize: 13, color: COLORS.dark }}>
                Write a reply
              </strong>
              <p className="text-muted mb-0" style={{ fontSize: 11, marginTop: 5 }}>
                Responding to {comment.sender}
              </p>
            </div>

            <textarea
              className="form-control"
              rows="4"
              placeholder={`Reply to ${comment.sender}...`}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              style={{
                fontSize: 13,
                lineHeight: 1.7,
                resize: "vertical",
                borderColor: COLORS.border,
                borderRadius: 8,
                padding: "13px 15px",
              }}
              required
            />

            <div
              className="d-flex justify-content-end align-items-center flex-wrap"
              style={{ gap: 12, marginTop: 16 }}
            >
              <button
                type="button"
                className="btn btn-light"
                style={{ fontSize: 12, padding: "9px 16px", borderRadius: 7 }}
                onClick={() => {
                  setActiveReply(null);
                  setReplyText("");
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="btn text-white"
                style={{
                  background: COLORS.green,
                  fontSize: 12,
                  fontWeight: 600,
                  padding: "9px 17px",
                  borderRadius: 7,
                }}
                disabled={!replyText.trim()}
              >
                <i className="ri-send-plane-fill" style={{ marginRight: 8 }} />
                Send reply
              </button>
            </div>
          </form>
        )}

        {/* NESTED REPLIES */}
        {comment.replies?.length > 0 && (
          <div
            style={{
              marginTop: 24,
              marginLeft: 8,
              paddingLeft: 22,
              borderLeft: "2px solid #DCE8E1",
            }}
          >
            {comment.replies.map((reply, index) => (
              <div
                key={reply.id}
                style={{
                  marginBottom: index !== comment.replies.length - 1 ? 24 : 0,
                }}
              >
                <ConversationComment
                  comment={reply}
                  activeReply={activeReply}
                  setActiveReply={setActiveReply}
                  replyText={replyText}
                  setReplyText={setReplyText}
                  onSubmitReply={onSubmitReply}
                  onLoadChildren={onLoadChildren}
                  loadingChildrenId={loadingChildrenId}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
