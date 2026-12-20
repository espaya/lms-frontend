import { useParams } from "react-router-dom";
import MyHeader from "../../components/MyHeader";
import Sidebar from "../../components/Sidebar";
import {
  ConversationCard,
  DeliveryOverviewCard,
  MessageActionsCard,
  MessageContentCard,
  MessageInformationCard,
} from "../../components/messages";
import useAdminMessageConversation from "./useAdminMessageConversation";

export default function AdminMessageSingle() {
  const { id: messageId } = useParams();
  const conversation = useAdminMessageConversation(messageId);

  const {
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
  } = conversation;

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
            <a
              href="/admin/dashboard/messages"
              className="d-inline-flex align-items-center text-decoration-none"
              style={{ color: "#079B59", fontSize: 13, fontWeight: 500 }}
            >
              <i className="ri-arrow-left-line mr-2" />Back to Messages
            </a>
          </div>

          {error && <div className="alert alert-danger" role="alert">{error}</div>}

          {notice && (
            <div className="alert alert-success alert-dismissible" role="status">
              {notice}
              <button
                type="button"
                className="close"
                aria-label="Close"
                onClick={() => setNotice("")}
              >
                <span aria-hidden="true">&times;</span>
              </button>
            </div>
          )}

          {loading ? (
            <div className="card" style={{ padding: 40, textAlign: "center" }}>
              <span className="spinner-border spinner-border-sm mr-2" role="status" />
              Loading conversation...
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
                  onLoadMore={loadMoreComments}
                />
              </div>

              <div className="col-xl-4 col-lg-4">
                <MessageInformationCard message={message} />
                <DeliveryOverviewCard
                  replyCount={replyCount}
                  commentCount={commentCount}
                  recipients={message.recipients}
                />
                <MessageActionsCard onDelete={handleDelete} />
              </div>
            </div>
          ) : (
            <div className="alert alert-warning">
              This message could not be found or you do not have permission to view it.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
