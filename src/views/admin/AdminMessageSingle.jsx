import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import MyHeader from "../../components/MyHeader";
import Sidebar from "../../components/Sidebar";

import {
  ConversationCard,
  DeliveryOverviewCard,
  MessageActionsCard,
  MessageContentCard,
  MessageInformationCard,
  countReplies,
} from "../../components/messages";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

function getAuthHeaders(json = false) {
  const token = localStorage.getItem("auth_token");
  return {
    Accept: "application/json",
    ...(json ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function apiRequest(path, options = {}) {
  if (!API_BASE) throw new Error("VITE_API_URL is not configured.");

  const response = await fetch(`${API_BASE}/api${path}`, {
    ...options,
    headers: {
      ...getAuthHeaders(Boolean(options.body)),
      ...options.headers,
    },
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    // Keep the HTTP status message below when the response is not JSON.
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Your session has expired. Please sign in again.");
    }
    const validationMessage = payload.errors
      ? Object.values(payload.errors).flat().join(" ")
      : null;
    throw new Error(
      validationMessage || payload.message || `Request failed (${response.status}).`,
    );
  }

  return payload;
}

function getInitials(name = "User") {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase() || "US";
}

function formatApiDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function mapReply(reply) {
  const sender =
    typeof reply.sender === "string"
      ? reply.sender
      : reply.sender?.name || reply.user?.name || "User";
  const role =
    reply.role || reply.sender_role || reply.user?.role || reply.sender?.role || "Student";
  const admin = /admin|administrator/i.test(String(role));

  return {
    id: reply.id,
    message_id: reply.message_id,
    parent_reply_id: reply.parent_reply_id ?? null,
    sender,
    role: admin ? "Administrator" : role,
    initials: getInitials(sender),
    date: formatApiDate(reply.created_at || reply.date),
    message: reply.body || reply.message || "",
    admin,
    replies: Array.isArray(reply.replies) ? reply.replies.map(mapReply) : [],
    replies_count: Number(reply.replies_count ?? reply.replies?.length ?? 0),
    has_more_replies: Boolean(reply.has_more_pages),
    next_cursor: reply.next_cursor || null,
  };
}

function mapMessage(source = {}) {
  const sender =
    typeof source.sender === "string"
      ? source.sender
      : source.sender?.name || source.user?.name || "Administrator";

  return {
    id: source.id,
    subject: source.subject || "Untitled message",
    category: source.category || source.type || "Message",
    status: source.status || source.delivery_status || "—",
    sender,
    date: formatApiDate(source.created_at || source.date),
    recipients: Number(
      source.recipients_count ?? source.recipient_count ?? source.recipients?.length ?? 0,
    ),
    content: source.body || source.content || "",
  };
}

function updateReplyTree(items, replyId, updater) {
  return items.map((item) => {
    if (String(item.id) === String(replyId)) return updater(item);
    if (item.replies?.length) {
      return { ...item, replies: updateReplyTree(item.replies, replyId, updater) };
    }
    return item;
  });
}

export default function AdminMessageSingle() {
  const { id: messageId } = useParams();
  const [message, setMessage] = useState(null);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [activeReply, setActiveReply] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadingChildrenId, setLoadingChildrenId] = useState(null);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMorePages, setHasMorePages] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const commentCount = comments.length;
  const replyCount = useMemo(() => countReplies(comments), [comments]);

  const loadConversation = useCallback(async ({ append = false, cursor = null } = {}) => {
    if (!messageId) return;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError("");

    try {
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
      const response = await apiRequest(
        `/messages/${encodeURIComponent(messageId)}/conversation${query}`,
      );
      const data = response.data || {};
      const incoming = (data.replies || []).map(mapReply);

      if (data.message) setMessage(mapMessage(data.message));
      setComments((current) => (append ? [...current, ...incoming] : incoming));
      setNextCursor(data.next_cursor || null);
      setHasMorePages(Boolean(data.has_more_pages));
    } catch (requestError) {
      setError(requestError.message || "Unable to load this conversation.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [messageId]);

  useEffect(() => {
    loadConversation();
  }, [loadConversation]);

  const handleAddComment = async (event) => {
    event.preventDefault();
    const body = newComment.trim();
    if (!body || submitting) return;

    setSubmitting(true);
    setError("");
    try {
      const response = await apiRequest(
        `/messages/${encodeURIComponent(messageId)}/replies`,
        { method: "POST", body: JSON.stringify({ body }) },
      );
      const created = response.data ? mapReply(response.data) : null;
      if (created) setComments((current) => [...current, created]);
      else await loadConversation();
      setNewComment("");
      setNotice(response.message || "Comment posted successfully.");
    } catch (requestError) {
      setError(requestError.message || "Unable to post your comment.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReply = async (parentId) => {
    const body = replyText.trim();
    if (!body || submitting) return;

    setSubmitting(true);
    setError("");
    try {
      const response = await apiRequest(
        `/messages/${encodeURIComponent(messageId)}/replies`,
        {
          method: "POST",
          body: JSON.stringify({ body, parent_reply_id: parentId }),
        },
      );
      const created = response.data ? mapReply(response.data) : null;
      if (created) {
        setComments((current) => updateReplyTree(current, parentId, (parent) => ({
          ...parent,
          replies: [...(parent.replies || []), created],
          replies_count: (parent.replies_count || 0) + 1,
        })));
      } else {
        await loadChildren({ id: parentId });
      }
      setReplyText("");
      setActiveReply(null);
      setNotice(response.message || "Reply sent successfully.");
    } catch (requestError) {
      setError(requestError.message || "Unable to send your reply.");
    } finally {
      setSubmitting(false);
    }
  };

  const loadChildren = async (comment) => {
    if (!comment?.id || loadingChildrenId === comment.id) return;
    setLoadingChildrenId(comment.id);
    setError("");
    try {
      const cursor = comment.next_cursor;
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
      const response = await apiRequest(
        `/messages/${encodeURIComponent(messageId)}/replies/${encodeURIComponent(comment.id)}/children${query}`,
      );
      const data = response.data || {};
      const incoming = (data.replies || []).map(mapReply);
      setComments((current) => updateReplyTree(current, comment.id, (parent) => ({
        ...parent,
        replies: cursor ? [...(parent.replies || []), ...incoming] : incoming,
        replies_count: parent.replies_count ?? incoming.length,
        next_cursor: data.next_cursor || null,
        has_more_replies: Boolean(data.has_more_pages),
      })));
    } catch (requestError) {
      setError(requestError.message || "Unable to load replies.");
    } finally {
      setLoadingChildrenId(null);
    }
  };

  const handleDelete = () => {
    window.alert("The delete-message endpoint has not been provided. No message was deleted.");
  };

  return (
    <div id="main-wrapper">
      <MyHeader />
      <Sidebar />
      <div className="content-body">
        <div className="container">
          <div className="page-title">
            <div className="row align-items-center justify-content-between">
              <div className="col-md-7">
                <div className="page-title-content">
                  <h3>Message Conversation</h3>
                  <p className="mb-2">Review the message and manage student discussions.</p>
                </div>
              </div>
              <div className="col-auto">
                <div className="breadcrumbs">
                  <a href="/admin/dashboard">Home</a>
                  <span><i className="ri-arrow-right-s-line" /></span>
                  <a href="/admin/dashboard/messages">Messages</a>
                  <span><i className="ri-arrow-right-s-line" /></span>
                  <span>Conversation</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mb-20">
            <a href="/admin/dashboard/messages" className="d-inline-flex align-items-center text-decoration-none" style={{ color: "#079B59", fontSize: 13, fontWeight: 500 }}>
              <i className="ri-arrow-left-line mr-2" />Back to Messages
            </a>
          </div>

          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          {notice && <div className="alert alert-success alert-dismissible" role="status">
            {notice}<button type="button" className="close" aria-label="Close" onClick={() => setNotice("")}><span aria-hidden="true">&times;</span></button>
          </div>}

          {loading ? (
            <div className="card" style={{ padding: 40, textAlign: "center" }}>
              <span className="spinner-border spinner-border-sm mr-2" role="status" />Loading conversation...
            </div>
          ) : message ? (
            <div className="row">
              <div className="col-xl-8 col-lg-8">
                <MessageContentCard message={message} />
                <ConversationCard
                  comments={comments}
                  commentCount={commentCount}
                  replyCount={replyCount}
                  activeReply={activeReply}
                  setActiveReply={setActiveReply}
                  replyText={replyText}
                  setReplyText={setReplyText}
                  onSubmitReply={handleSubmitReply}
                  onLoadChildren={loadChildren}
                  loadingChildrenId={loadingChildrenId}
                  newComment={newComment}
                  setNewComment={setNewComment}
                  onAddComment={handleAddComment}
                  submitting={submitting}
                  hasMorePages={hasMorePages}
                  loadingMore={loadingMore}
                  onLoadMore={() => loadConversation({ append: true, cursor: nextCursor })}
                />
              </div>
              <div className="col-xl-4 col-lg-4">
                <MessageInformationCard message={message} />
                <DeliveryOverviewCard replyCount={replyCount} commentCount={commentCount} recipients={message.recipients} />
                <MessageActionsCard onDelete={handleDelete} />
              </div>
            </div>
          ) : (
            <div className="alert alert-warning">This message could not be found or you do not have permission to view it.</div>
          )}
        </div>
      </div>
    </div>
  );
}
