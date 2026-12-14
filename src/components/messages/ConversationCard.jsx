import React from "react";
import ConversationComment from "./ConversationComment";
import { COLORS, cardStyle, sectionHeading } from "./constants";

export default function ConversationCard({
  comments,
  commentCount,
  replyCount,
  activeReply,
  setActiveReply,
  replyText,
  setReplyText,
  onSubmitReply,
  onLoadChildren,
  loadingChildrenId,
  submitting = false,
  hasMorePages = false,
  loadingMore = false,
  onLoadMore,
  newComment,
  setNewComment,
  onAddComment,
}) {
  return (
    <div className="card mb-20" style={cardStyle}>
      {/* ROOMIER CONVERSATION HEADER */}
      <div
        className="card-header bg-white d-flex justify-content-between align-items-center flex-wrap"
        style={{
          borderBottom: `1px solid ${COLORS.border}`,
          padding: "24px 28px",
          gap: 16,
        }}
      >
        <div className="d-flex align-items-center" style={{ gap: 16 }}>
          <i
            className="ri-chat-3-line"
            style={{
              color: COLORS.green,
              fontSize: 25,
            }}
          />

          <div>
            <h4 className="mb-0" style={sectionHeading}>
              Conversation
            </h4>
            <small className="text-muted">
              Student comments and administrator responses
            </small>
          </div>
        </div>

        <span
          className="badge rounded-pill d-inline-flex align-items-center mt-2 mt-md-0"
          style={{
            background: "#F0F3F7",
            color: COLORS.dark,
            fontSize: 11,
            padding: "10px 15px",
            gap: 8,
          }}
        >
          <i className="ri-chat-3-line" style={{ color: COLORS.green }} />
          {commentCount} comments · {replyCount} replies
        </span>
      </div>

      {/* ROOMIER CONVERSATION CONTENT */}
      <div className="card-body" style={{ padding: "32px 28px" }}>
        {comments.length === 0 ? (
          <div className="text-center" style={{ padding: "48px 20px" }}>
            <i
              className="ri-chat-3-line text-muted"
              style={{ fontSize: 40 }}
            />
            <p className="text-muted mt-3 mb-0">
              No comments yet. Start the conversation below.
            </p>
          </div>
        ) : (
          <div>
            {comments.map((comment, index) => (
              <div
                key={comment.id}
                style={{
                  marginBottom: index !== comments.length - 1 ? 36 : 0,
                }}
              >
                <ConversationComment
                  comment={comment}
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
        {hasMorePages && (
          <div className="text-center mt-4">
            <button type="button" className="btn btn-light" onClick={onLoadMore} disabled={loadingMore} style={{ border: "1px solid #D4DCE6", borderRadius: 7, fontSize: 12, padding: "10px 18px" }}>
              {loadingMore ? "Loading..." : "Load more comments"}
            </button>
          </div>
        )}
      </div>

      {/* ADD COMMENT PANEL */}
      <div
        className="card-body"
        style={{
          borderTop: `1px solid ${COLORS.border}`,
          padding: "28px",
        }}
      >
        <div
          className="rounded"
          style={{
            background: COLORS.greenSoft,
            border: "1px solid #E0F2E8",
            padding: "26px",
          }}
        >
          <form onSubmit={onAddComment}>
            <div
              className="d-flex align-items-center"
              style={{ gap: 16, marginBottom: 22 }}
            >
              <div
                className="rounded d-flex align-items-center justify-content-center"
                style={{
                  width: 43,
                  height: 43,
                  minWidth: 43,
                  background: "#D9F3E5",
                  color: COLORS.green,
                }}
              >
                <i className="ri-edit-2-line fs-4" />
              </div>

              <div>
                <h5
                  className="mb-2 font-weight-bold"
                  style={{
                    color: COLORS.dark,
                    fontSize: 16,
                  }}
                >
                  Add a comment
                </h5>
                <small className="text-muted">
                  Post a new message to the conversation.
                </small>
              </div>
            </div>

            <textarea
              className="form-control"
              rows="3"
              placeholder="Write your comment here..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              style={{
                background: "#FFFFFF",
                border: "1px solid #C8D2DF",
                borderRadius: 8,
                fontSize: 12,
                resize: "vertical",
              }}
              required
            />

            <div className="d-flex justify-content-between align-items-center flex-wrap mt-3">
              <small className="text-muted">
                <i className="ri-information-line mr-1" />
                This will appear as a new conversation comment.
              </small>

              <button
                type="submit"
                className="btn text-white"
                disabled={!newComment.trim() || submitting}
                style={{
                  background: COLORS.green,
                  borderRadius: 7,
                  fontSize: 12,
                  padding: "12px 19px",
                  fontWeight: 600,
                }}
              >
                <i
                  className="ri-send-plane-line"
                  style={{ marginRight: 9 }}
                />
                {submitting ? "Posting..." : "Post comment"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
