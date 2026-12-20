import { formatDate } from "../../utils/DateFormatter";
export function getInitials(name = "User") {
  return (
    String(name)
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] || "")
      .join("")
      .toUpperCase() || "US"
  );
}

function getApiRole(reply) {
  const possibleRoles = [
    reply.role,
    reply.sender_role,
    reply.sender?.role,
    reply.user?.role,
    reply.sender?.roles,
    reply.user?.roles,
  ];

  for (const value of possibleRoles) {
    if (!value) continue;

    // Handle role returned as a string.
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }

    // Handle role returned as an object.
    if (typeof value === "object" && !Array.isArray(value)) {
      const roleName = value.name || value.title || value.slug;

      if (roleName) return String(roleName).trim();
    }

    // Handle roles returned as an array.
    if (Array.isArray(value) && value.length) {
      const role = value[0];

      if (typeof role === "string") return role;

      if (role && typeof role === "object") {
        const roleName = role.name || role.title || role.slug;

        if (roleName) return String(roleName).trim();
      }
    }
  }

  return "—";
}

export function mapReply(reply) {
  const sender = formatName(
    typeof reply.sender === "string"
      ? reply.sender
      : reply.sender?.name || reply.user?.name || "User",
  );

  const role = getApiRole(reply);

  const admin = /admin|administrator/i.test(role);

  return {
    id: reply.id,
    message_id: reply.message_id,
    parent_reply_id: reply.parent_reply_id ?? null,
    sender,
    role,
    initials: getInitials(sender),
    date: formatDate(reply.created_at || reply.date),
    message: reply.body || reply.message || "",
    admin,
    replies: Array.isArray(reply.replies) ? reply.replies.map(mapReply) : [],
    replies_count: Number(reply.replies_count ?? reply.replies?.length ?? 0),
    has_more_replies: Boolean(reply.has_more_pages),
    next_cursor: reply.next_cursor || null,
  };
}

export function mapMessage(source = {}) {
  const sender = formatName(
    typeof source.sender === "string"
      ? source.sender
      : source.sender?.name || source.user?.name || "Administrator",
  );

  return {
    id: source.id,
    subject: source.subject || "Untitled message",
    category: source.category || source.type || "Message",
    status: source.status || source.delivery_status || "—",
    sender,
    date: formatDate(source.created_at || source.date),
    recipients: Number(
      source.recipients_count ??
        source.recipient_count ??
        source.recipients?.length ??
        0,
    ),
    content: source.body || source.content || "",
  };
}

export function formatName(name = "User") {
  return String(name)
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}
