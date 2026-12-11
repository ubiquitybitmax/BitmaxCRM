export function getPayload(response) {
  return response?.data ?? response ?? {};
}

export function getItems(response, keys = ['tickets', 'messages', 'teams', 'members', 'teamMembers', 'agents']) {
  const payload = getPayload(response);
  if (Array.isArray(payload)) {
    return payload;
  }
  for (const key of keys) {
    if (Array.isArray(payload[key])) {
      return payload[key];
    }
  }
  return [];
}

export function getTicketId(ticket) {
  return String(ticket?.id ?? ticket?._id ?? '');
}

export function formatDate(value) {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

export function getMessageId(message) {
  return String(message?.id ?? message?._id ?? '');
}

export function getConversationId(ticket, conversation) {
  return String(
    conversation?.id ??
    conversation?._id ??
    ticket?.conversationId?.id ??
    ticket?.conversationId?._id ??
    ticket?.conversationId ??
    '',
  );
}
