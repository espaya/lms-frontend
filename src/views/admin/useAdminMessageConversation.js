import { useCallback, useEffect, useMemo, useState } from "react";
import { countReplies } from "../../components/messages";
import { apiRequest } from "./adminMessageSingle.api";
import { mapMessage, mapReply } from "./adminMessageSingle.mappers";
import {
  mergeReplyLists,
  upsertReply,
  updateReplyTree,
} from "./adminMessageSingle.replyTree";

export default function useAdminMessageConversation(messageId) {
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

  const loadConversation = useCallback(async ({
    append = false,
    cursor = null,
    preserve = false,
  } = {}) => {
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

      setComments((current) => {
        if (append) {
          const existingIds = new Set(current.map((item) => String(item.id)));
          return [
            ...current,
            ...incoming.filter((item) => !existingIds.has(String(item.id))),
          ];
        }

        return preserve ? mergeReplyLists(current, incoming) : incoming;
      });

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

  // REST is the source of truth; Echo keeps the open conversation live.
  useEffect(() => {
    if (!messageId) return undefined;

    let echo;
    let pusherConnection;
    let stateChangeHandler;
    let previousConnectionState = null;
    let hasConnectedOnce = false;
    let active = true;

    const subscribe = async () => {
      try {
        const { getEcho } = await import("../../services/echo");
        if (!active) return;

        echo = getEcho();
        const channel = echo.private(`messages.${messageId}`);

        channel.listen(".message.reply.created", (event) => {
          const incoming = event?.reply;
          if (!incoming || String(incoming.message_id) !== String(messageId)) {
            return;
          }

          const mapped = mapReply(incoming);
          setComments((current) => upsertReply(current, mapped));
        });

        pusherConnection = echo.connector?.pusher?.connection;

        if (pusherConnection) {
          stateChangeHandler = ({ current }) => {
            const reconnected =
              hasConnectedOnce &&
              previousConnectionState !== "connected" &&
              current === "connected";

            previousConnectionState = current;
            if (current === "connected") hasConnectedOnce = true;

            if (reconnected && active) {
              loadConversation({ preserve: true });
            }
          };

          previousConnectionState = pusherConnection.state;
          if (previousConnectionState === "connected") hasConnectedOnce = true;
          pusherConnection.bind("state_change", stateChangeHandler);
        }
      } catch (connectionError) {
        console.error("Unable to subscribe to the live conversation:", connectionError);
      }
    };

    subscribe();

    return () => {
      active = false;

      if (pusherConnection && stateChangeHandler) {
        pusherConnection.unbind("state_change", stateChangeHandler);
      }

      if (echo) echo.leave(`messages.${messageId}`);
    };
  }, [messageId, loadConversation]);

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
      if (created) setComments((current) => upsertReply(current, created));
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
        setComments((current) => upsertReply(current, created));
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

  const loadMoreComments = () => {
    if (hasMorePages && nextCursor && !loadingMore) {
      loadConversation({ append: true, cursor: nextCursor });
    }
  };

  const handleDelete = () => {
    window.alert("The delete-message endpoint has not been provided. No message was deleted.");
  };

  return {
    message,
    comments,
    commentCount,
    replyCount,
    newComment,
    setNewComment,
    activeReply,
    setActiveReply,
    replyText,
    setReplyText,
    loading,
    submitting,
    loadingChildrenId,
    hasMorePages,
    loadingMore,
    error,
    notice,
    setNotice,
    handleAddComment,
    handleSubmitReply,
    loadChildren,
    loadMoreComments,
    handleDelete,
  };
}
