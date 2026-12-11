import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';
import { useScreenShare } from '../../hooks/useScreenShare';
import { agentService, customerTicketService, supervisorService } from '../../services/support.service';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDate, getConversationId, getItems, getMessageId, getPayload } from './support.utils';
import { ScreenSharePanel } from './ScreenSharePanel';
import { FiCheckCircle, FiHelpCircle } from 'react-icons/fi';

const serviceByRole = {
  customer: customerTicketService,
  agent: agentService,
  supervisor: supervisorService,
};

function getTicket(response) {
  const payload = getPayload(response);
  return payload.ticket ?? payload;
}

function getMessages(response) {
  return getItems(response, ['messages']);
}

function mergeMessages(current, incoming) {
  const merged = new Map();
  for (const message of [...current, ...incoming]) {
    if (
      message.isInternal ||
      message.senderName === 'Bitmax Support Bot' ||
      message.sender?.name === 'Bitmax Support Bot'
    ) continue;
    const key = getMessageId(message) || message.clientMessageId;
    if (key) merged.set(String(key), message);
  }
  return [...merged.values()].sort((left, right) => (
    new Date(left.createdAt || 0).getTime() - new Date(right.createdAt || 0).getTime()
  ));
}

export function TicketConversation({ ticketId, role = 'customer', onClose }) {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const selectedTicketId = ticketId || searchParams.get('ticketId');
  const service = serviceByRole[role];
  const [ticket, setTicket] = useState(null);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [typingUser, setTypingUser] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [customerStatusUpdating, setCustomerStatusUpdating] = useState(false);
  const [customerStatusFeedback, setCustomerStatusFeedback] = useState('');
  const typingTimer = useRef(null);
  const scrollRef = useRef(null);
  const markedReadIds = useRef(new Set());
  const loadRequestId = useRef(0);
  const conversationId = useMemo(
    () => getConversationId(ticket, conversation),
    [ticket, conversation],
  );
  const socketConversationId = conversationId;
  const {
    socket,
    connected,
    connectionError,
    sendMessage,
    startTyping,
    stopTyping,
    markRead,
  } = useSocket(socketConversationId);
  const screenShare = useScreenShare({
    conversationId: socketConversationId,
    role,
    socket,
    connected,
  });
  const latestAgentReply = [...messages].reverse().find(
    (message) => message.senderRole === 'agent' && !message.isInternal,
  );
  const latestAgentReplyTime = new Date(latestAgentReply?.createdAt || 0).getTime();
  const ticketUpdatedTime = new Date(ticket?.updatedAt || 0).getTime();
  const showCustomerStatusPrompt = role === 'customer'
    && ['new', 'open', 'pending'].includes(status)
    && latestAgentReplyTime > ticketUpdatedTime;

  const loadConversation = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    if (!selectedTicketId || !service) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    setTicket(null);
    setConversation(null);
    setMessages([]);
    setTypingUser('');
    setCustomerStatusFeedback('');
    try {
      const ticketResponse = role === 'customer'
        ? await customerTicketService.get(selectedTicketId)
        : await service.ticket(selectedTicketId);
      if (requestId !== loadRequestId.current) return;
      const nextTicket = getTicket(ticketResponse);
      setTicket(nextTicket);
      setStatus(nextTicket.status || '');
      setPriority(nextTicket.priority || '');

      let nextConversation = getPayload(ticketResponse).conversation ?? null;
      if (role === 'customer') {
        const conversationResponse = await customerTicketService.conversation(selectedTicketId);
        if (requestId !== loadRequestId.current) return;
        const conversationPayload = getPayload(conversationResponse);
        nextConversation = conversationPayload.conversation ?? nextConversation;
      }
      setConversation(nextConversation);

      const messages = [];
      let page = 1;
      let pageCount = 1;
      do {
        const messagesResponse = await service.messages(selectedTicketId, { page, limit: 100 });
        if (requestId !== loadRequestId.current) return;
        const payload = getPayload(messagesResponse);
        messages.push(...getMessages(messagesResponse));
        pageCount = Math.max(1, Number(payload.pagination?.pages) || 1);
        page += 1;
      } while (page <= pageCount);
      setMessages((current) => mergeMessages(current, messages));
    } catch (requestError) {
      if (requestId === loadRequestId.current) {
        setError(requestError.message || 'Unable to load this conversation.');
      }
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, [role, selectedTicketId, service]);

  useEffect(() => {
    void loadConversation();
  }, [loadConversation]);

  useEffect(() => {
    if (!socket) {
      return undefined;
    }
    const handleNewMessage = (payload) => {
      const message = payload?.message ?? payload;
      const incomingConversationId = String(
        payload?.conversationId ?? message?.conversationId ?? '',
      );
      if (
        !conversationId ||
        incomingConversationId !== String(conversationId) ||
        message?.isInternal
      ) {
        return;
      }
      setMessages((current) => mergeMessages(current, [message]));
      if (String(message?.senderId?._id ?? message?.senderId ?? '') !== String(user?.id ?? user?._id ?? '')) {
        markRead(getMessageId(message));
      }
    };
    const handleTypingStart = (payload) => {
      if (!conversationId || String(payload?.conversationId || '') !== String(conversationId)) {
        return;
      }
      const sender = payload?.user?.name || payload?.name || 'The other participant';
      setTypingUser(sender);
    };
    const handleTypingStop = (payload) => {
      if (String(payload?.conversationId || '') === String(conversationId)) {
        setTypingUser('');
      }
    };
    const handleMessageRead = (payload) => {
      if (String(payload?.conversationId || '') !== String(conversationId)) return;
      if (payload?.messageId) {
        setMessages((current) => current.map((message) => (
          getMessageId(message) !== String(payload.messageId)
            ? message
            : {
                ...message,
                readBy: (message.readBy || []).some(
                  (receipt) => String(receipt.userId?._id ?? receipt.userId) === String(payload.readBy?.userId),
                )
                  ? message.readBy
                  : [...(message.readBy || []), payload.readBy || payload],
              }
        )));
        if (role === 'agent') {
          window.dispatchEvent(new CustomEvent('crm:agent-ticket-updated', {
            detail: { ticketId: String(selectedTicketId) },
          }));
        }
      }
    };
    const handleSocketError = (payload) => {
      setError(payload?.message || 'The live message could not be delivered.');
    };
    const handleTicketStatus = (payload) => {
      if (!payload?.ticketId || String(payload.ticketId) === String(selectedTicketId)) {
        if (payload?.status) {
          setStatus(payload.status);
          setTicket((current) => current ? { ...current, status: payload.status } : current);
        }
      }
    };
    const handleTicketAssigned = (payload) => {
      if (String(payload?.ticketId || '') !== String(selectedTicketId)) return;
      if (payload?.assignedAgent) {
        setTicket((current) => current
          ? { ...current, assignedAgentId: payload.assignedAgent }
          : current);
      }
    };
    socket.on('message:new', handleNewMessage);
    socket.on('typing:start', handleTypingStart);
    socket.on('typing:stop', handleTypingStop);
    socket.on('message:read', handleMessageRead);
    socket.on('message:error', handleSocketError);
    socket.on('ticket:status_changed', handleTicketStatus);
    socket.on('ticket:assigned', handleTicketAssigned);
    return () => {
      socket.off('message:new', handleNewMessage);
      socket.off('typing:start', handleTypingStart);
      socket.off('typing:stop', handleTypingStop);
      socket.off('message:read', handleMessageRead);
      socket.off('message:error', handleSocketError);
      socket.off('ticket:status_changed', handleTicketStatus);
      socket.off('ticket:assigned', handleTicketAssigned);
    };
  }, [conversationId, markRead, selectedTicketId, socket, user]);

  useEffect(() => {
    markedReadIds.current.clear();
  }, [conversationId]);

  useEffect(() => {
    if (!connected) return;
    const currentUserId = String(user?.id ?? user?._id ?? '');
    messages.forEach((message) => {
      const id = getMessageId(message);
      const senderId = String(message.senderId?._id ?? message.senderId ?? '');
      if (id && senderId !== currentUserId && !markedReadIds.current.has(id)) {
        markedReadIds.current.add(id);
        markRead(id);
      }
    });
  }, [connected, markRead, messages, user]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, typingUser]);

  useEffect(() => () => clearTimeout(typingTimer.current), []);

  const handleSend = async (event) => {
    event.preventDefault();
    const messageContent = content.trim();
    if (!messageContent || sending) {
      return;
    }
    setSending(true);
    setError('');
    try {
      const clientMessageId = globalThis.crypto?.randomUUID
        ? globalThis.crypto.randomUUID()
        : `msg-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const socketResult = connected
        ? await sendMessage(messageContent, clientMessageId)
        : { delivered: false };
      const response = socketResult.delivered
        ? socketResult
        : await service.sendMessage(selectedTicketId, messageContent, clientMessageId);
      const payload = getPayload(response);
      const createdMessages = [
        payload.message ?? payload,
      ].filter((message) => message && !message.isInternal);
      if (createdMessages.length) {
        setMessages((current) => mergeMessages(current, createdMessages));
      }
      setContent('');
      stopTyping();
    } catch (requestError) {
      setError(requestError.message || 'Message could not be sent.');
    } finally {
      setSending(false);
    }
  };

  const updateStatusOrPriority = async (field, value) => {
    try {
      if (field === 'status') {
        await agentService.status(selectedTicketId, value);
        setStatus(value);
      } else {
        await agentService.priority(selectedTicketId, value);
        setPriority(value);
      }
      setTicket((current) => ({ ...current, [field]: value }));
    } catch (requestError) {
      setError(requestError.message || `Unable to update ticket ${field}.`);
    }
  };

  const updateCustomerTicketStatus = async (nextStatus) => {
    if (customerStatusUpdating) return;
    setCustomerStatusUpdating(true);
    setError('');
    setCustomerStatusFeedback('');
    try {
      const response = await customerTicketService.updateStatus(selectedTicketId, nextStatus);
      const updatedTicket = getTicket(response);
      setTicket((current) => ({ ...current, ...updatedTicket }));
      setStatus(updatedTicket.status || nextStatus);
      setCustomerStatusFeedback(nextStatus === 'resolved'
        ? 'Thanks for confirming. This ticket is now resolved.'
        : 'Got it. This ticket remains pending for our team to follow up.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to update this ticket.');
    } finally {
      setCustomerStatusUpdating(false);
    }
  };

  const assignedAgent = ticket?.assignedAgent || ticket?.assignedAgentId || conversation?.assignedAgentId;
  const assignedAgentId = typeof assignedAgent === 'object'
    ? assignedAgent?.id ?? assignedAgent?._id
    : assignedAgent;
  const currentUserId = user?.id ?? user?._id;
  const assignedAgentName = typeof assignedAgent === 'object'
    ? assignedAgent?.name
    : null;
  const assignedAgentStatus = typeof assignedAgent === 'object'
    ? assignedAgent?.status
    : null;

  if (loading) {
    return <div className="support-state" role="status">Loading conversation…</div>;
  }
  if (error && !ticket) {
    return <div className="alert-error" role="alert">{error}</div>;
  }
  if (!ticket) {
    return <EmptyState title="Select a ticket" message="Choose a ticket to view its conversation." />;
  }

  return (
    <section className="ticket-conversation" aria-label="Ticket conversation">
      <header className="conversation-header">
        <div>
          <p className="eyebrow">{ticket.ticketNumber || 'Ticket'}</p>
          <h2>{ticket.subject}</h2>
          <p>{ticket.description}</p>
          {(role === 'agent' || role === 'supervisor') && ticket.customerId?.name && <p>Customer: {ticket.customerId.name}</p>}
          {assignedAgentName ? (
            <p>Assigned support agent: {assignedAgentName}{assignedAgentStatus ? ` (${assignedAgentStatus})` : ''}</p>
          ) : (
            <p>Assigned support agent: Not assigned</p>
          )}
          {role === 'customer' && !assignedAgentName && (
            <p className="waiting-for-agent" role="status">
              Waiting for an available support agent. Your ticket is saved, and we’ll notify you when an agent is assigned.
            </p>
          )}
        </div>
        {onClose && <button className="btn-secondary" type="button" onClick={onClose}>Close</button>}
      </header>
      <div className="conversation-controls">
        <span className={`status-pill status-${ticket.status}`}>{String(ticket.status || '').replaceAll('_', ' ')}</span>
        {role === 'agent' && (
          <>
            <label>
              Status
              <select value={status} onChange={(event) => void updateStatusOrPriority('status', event.target.value)}>
                {['new', 'open', 'pending', 'resolved', 'closed'].map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label>
              Priority
              <select value={priority} onChange={(event) => void updateStatusOrPriority('priority', event.target.value)}>
                {['low', 'medium', 'high', 'urgent'].map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          </>
        )}
        <span className={role === 'supervisor' || connected ? 'connection-state is-connected' : 'connection-state'}>
          {role === 'supervisor' ? 'Read-only supervisor view' : connected ? 'Live connection' : connectionError || 'Reconnecting…'}
        </span>
      </div>
      <ScreenSharePanel
        role={role}
        canRequest={Boolean(
          role === 'agent' &&
          conversationId &&
          assignedAgentId &&
          String(assignedAgentId) === String(currentUserId),
        )}
        {...screenShare}
      />
      {error && <div className="alert-error" role="alert">{error}</div>}
      <div className="message-list" ref={scrollRef} aria-live="polite">
        {!messages.length ? (
          <EmptyState icon="💬" title="No messages yet" message="Messages in this support conversation will appear here." />
        ) : messages.map((message, index) => {
          const senderId = String(message.senderId?._id ?? message.senderId ?? '');
          const currentUserId = String(user?.id ?? user?._id ?? '');
          const ownMessage = message.senderRole === role
            || Boolean(senderId && senderId === currentUserId);
          return (
            <article
              className={`chat-message ${ownMessage ? 'chat-message-own' : ''}`}
              key={getMessageId(message) || `${message.createdAt}-${index}`}
            >
              <div className="chat-message-meta">
                <strong>{message.sender?.name || message.senderName || (ownMessage ? 'You' : message.senderRole === 'system' ? 'System' : 'Support')}</strong>
                <time dateTime={message.createdAt}>{formatDate(message.createdAt)}</time>
              </div>
              <p>{message.content}</p>
              {ownMessage && message.readBy?.length > 0 && <small className="read-receipt">Read</small>}
            </article>
          );
        })}
        {typingUser && <p className="typing-indicator" role="status">{typingUser} is typing…</p>}
      </div>
      {showCustomerStatusPrompt && (
        <section className="customer-resolution-prompt" aria-labelledby="customer-resolution-title">
          <div className="customer-resolution-copy">
            <span className="customer-resolution-icon"><FiHelpCircle aria-hidden="true" /></span>
            <div>
              <h3 id="customer-resolution-title">Did this reply resolve your issue?</h3>
              <p>Choose resolved if everything is fixed, or pending if you still need help.</p>
            </div>
          </div>
          <div className="customer-resolution-actions">
            <button
              className="btn-secondary dashboard-action"
              type="button"
              disabled={customerStatusUpdating}
              onClick={() => void updateCustomerTicketStatus('pending')}
            >
              I still need help
            </button>
            <button
              className="btn-primary dashboard-action"
              type="button"
              disabled={customerStatusUpdating}
              onClick={() => void updateCustomerTicketStatus('resolved')}
            >
              <FiCheckCircle aria-hidden="true" />
              Mark resolved
            </button>
          </div>
        </section>
      )}
      {customerStatusFeedback && (
        <p className="customer-status-feedback" role="status">{customerStatusFeedback}</p>
      )}
      {role !== 'supervisor' && (
        <form className="chat-composer" onSubmit={handleSend}>
          <label className="sr-only" htmlFor="support-message">Message</label>
          <textarea
            id="support-message"
            value={content}
            maxLength={10000}
            onChange={(event) => {
              setContent(event.target.value);
              startTyping();
              clearTimeout(typingTimer.current);
              typingTimer.current = setTimeout(stopTyping, 1200);
            }}
            placeholder="Write a message…"
            rows={2}
            required
          />
          <button className="btn-primary" type="submit" disabled={!content.trim() || sending || !conversationId}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </form>
      )}
    </section>
  );
}
