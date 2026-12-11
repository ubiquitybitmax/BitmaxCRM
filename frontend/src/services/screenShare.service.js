import { apiRequest } from './auth.service';

function jsonOptions(body) {
  return {
    method: 'POST',
    body: JSON.stringify(body),
  };
}

export const screenShareService = {
  request(conversationId) {
    return apiRequest(
      `/conversations/${encodeURIComponent(conversationId)}/screen-share/request`,
      jsonOptions({}),
    );
  },
  current(conversationId) {
    return apiRequest(`/conversations/${encodeURIComponent(conversationId)}/screen-share`);
  },
  get(sessionId) {
    return apiRequest(`/screen-share/${encodeURIComponent(sessionId)}`);
  },
  consent(sessionId, decision) {
    return apiRequest(
      `/screen-share/${encodeURIComponent(sessionId)}/consent`,
      jsonOptions({ decision }),
    );
  },
  permission(sessionId, granted) {
    return apiRequest(
      `/screen-share/${encodeURIComponent(sessionId)}/permission`,
      jsonOptions({ granted }),
    );
  },
  error(sessionId, code) {
    return apiRequest(
      `/screen-share/${encodeURIComponent(sessionId)}/error`,
      jsonOptions({ code }),
    );
  },
  end(sessionId, reason) {
    return apiRequest(
      `/screen-share/${encodeURIComponent(sessionId)}/end`,
      jsonOptions({ reason }),
    );
  },
};
