export function updateReplyTree(items, replyId, updater) {
  return items.map((item) => {
    if (String(item.id) === String(replyId)) return updater(item);

    if (item.replies?.length) {
      return {
        ...item,
        replies: updateReplyTree(item.replies, replyId, updater),
      };
    }

    return item;
  });
}

export function mergeReplyLists(existing = [], incoming = []) {
  const existingById = new Map(existing.map((item) => [String(item.id), item]));

  const merged = incoming.map((item) => {
    const previous = existingById.get(String(item.id));
    if (!previous) return item;

    return {
      ...previous,
      ...item,
      replies: mergeReplyLists(previous.replies || [], item.replies || []),
      // Preserve locally loaded child pages if the API omits nested replies.
      next_cursor: item.next_cursor ?? previous.next_cursor ?? null,
      has_more_replies: item.has_more_replies ?? previous.has_more_replies ?? false,
    };
  });

  const incomingIds = new Set(incoming.map((item) => String(item.id)));
  existing.forEach((item) => {
    if (!incomingIds.has(String(item.id))) merged.push(item);
  });

  return merged;
}

export function upsertReply(items, reply) {
  if (reply.parent_reply_id == null) {
    const exists = items.some((item) => String(item.id) === String(reply.id));

    return exists
      ? items.map((item) => (
          String(item.id) === String(reply.id)
            ? { ...item, ...reply, replies: item.replies || [] }
            : item
        ))
      : [...items, reply];
  }

  let parentFound = false;

  const updated = items.map((item) => {
    if (String(item.id) === String(reply.parent_reply_id)) {
      parentFound = true;
      const children = item.replies || [];
      const alreadyExists = children.some(
        (child) => String(child.id) === String(reply.id),
      );

      return {
        ...item,
        replies: alreadyExists
          ? children.map((child) => (
              String(child.id) === String(reply.id)
                ? { ...child, ...reply }
                : child
            ))
          : [...children, reply],
        replies_count: alreadyExists
          ? item.replies_count
          : Math.max(Number(item.replies_count || 0) + 1, children.length + 1),
      };
    }

    if (item.replies?.length) {
      const nextChildren = upsertReply(item.replies, reply);
      if (nextChildren !== item.replies) {
        parentFound = true;
        return { ...item, replies: nextChildren };
      }
    }

    return item;
  });

  return parentFound ? updated : items;
}
