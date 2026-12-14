export function countReplies(items = []) {
  return items.reduce(
    (total, item) =>
      total + (item.replies || []).length + countReplies(item.replies || []),
    0,
  );
}

export function addNestedReply(items, parentId, newReply) {
  return items.map((item) => {
    if (item.id === parentId) {
      return {
        ...item,
        replies: [...(item.replies || []), newReply],
      };
    }

    return {
      ...item,
      replies: addNestedReply(item.replies || [], parentId, newReply),
    };
  });
}

export function formatDate() {
  return new Date().toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
