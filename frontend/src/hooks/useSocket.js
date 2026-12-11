import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/auth.service';

function getSocketUrl() {
  const configuredUrl = import.meta.env.VITE_SOCKET_URL;
  if (configuredUrl) {
    return configuredUrl;
  }
  const apiUrl = import.meta.env.VITE_API_URL || '/api';
  if (/^https?:\/\//i.test(apiUrl)) {
    return apiUrl.replace(/\/api\/?$/, '');
  }
  return window.location.origin;
}

export function useSocket(conversationId) {
  const { isAuthenticated } = useAuth();
  const socketRef = useRef(null);
  const refreshingSocketAuth = useRef(false);
  const [socketInstance, setSocketInstance] = useState(null);
  const [connected, setConnected] = useState(false);
  const [connectionError, setConnectionError] = useState('');

  useEffect(() => {
    if (!isAuthenticated) {
      setConnected(false);
      return undefined;
    }

    const socket = io(getSocketUrl(), {
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5000,
    });
    socketRef.current = socket;
    setSocketInstance(socket);

    const joinConversation = () => {
      refreshingSocketAuth.current = false;
      setConnected(true);
      setConnectionError('');
      if (conversationId) {
        socket.emit('conversation:join', { conversationId });
      }
    };
    const handleDisconnect = () => setConnected(false);
    const handleConnectError = (error) => {
      setConnected(false);
      setConnectionError(error?.message || 'Live connection unavailable');
      if (
        !refreshingSocketAuth.current &&
        /unauthorized|expired|authentication/i.test(error?.message || '')
      ) {
        refreshingSocketAuth.current = true;
        void authService.refresh().then(() => {
          if (!socket.connected) socket.connect();
        }).catch(() => {
          setConnectionError('Your session expired. Sign in again to continue chatting.');
        });
      }
    };

    socket.on('connect', joinConversation);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);

    return () => {
      if (conversationId) {
        socket.emit('conversation:leave', { conversationId });
      }
      socket.off('connect', joinConversation);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.disconnect();
      socketRef.current = null;
      setSocketInstance(null);
      setConnected(false);
    };
  }, [conversationId, isAuthenticated]);

  const sendMessage = useCallback((content, clientMessageId) => {
    if (!conversationId || !socketRef.current?.connected) {
      return Promise.resolve({ delivered: false });
    }
    return new Promise((resolve) => {
      socketRef.current.timeout(3000).emit('message:send', {
        conversationId,
        content,
        clientMessageId,
        messageType: 'text',
        isInternal: false,
      }, (timeoutError, response) => {
        if (timeoutError || !response?.success) {
          resolve({ delivered: false });
          return;
        }
        resolve({ delivered: true, ...response });
      });
    });
  }, [conversationId]);

  const startTyping = useCallback(() => {
    if (conversationId && socketRef.current?.connected) {
      socketRef.current.emit('typing:start', { conversationId });
    }
  }, [conversationId]);

  const stopTyping = useCallback(() => {
    if (conversationId && socketRef.current?.connected) {
      socketRef.current.emit('typing:stop', { conversationId });
    }
  }, [conversationId]);

  const markRead = useCallback((messageId) => {
    if (conversationId && socketRef.current?.connected && messageId) {
      socketRef.current.emit('message:read', { conversationId, messageId });
    }
  }, [conversationId]);

  return {
    socket: socketInstance,
    connected,
    connectionError,
    sendMessage,
    startTyping,
    stopTyping,
    markRead,
  };
}
