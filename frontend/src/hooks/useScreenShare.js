import { useCallback, useEffect, useRef, useState } from 'react';
import { screenShareService } from '../services/screenShare.service';

const TERMINAL_STATUSES = new Set(['declined', 'failed', 'ended']);
const OPEN_STATUSES = new Set(['requested', 'accepted', 'connecting', 'active']);

function sessionFrom(payload) {
  return payload?.session ?? payload;
}

function emitWithAck(socket, eventName, payload) {
  return new Promise((resolve, reject) => {
    if (!socket?.connected) {
      reject(new Error('Live connection unavailable'));
      return;
    }
    const timer = setTimeout(() => reject(new Error('Screen-share server did not respond')), 5000);
    socket.emit(eventName, payload, (response) => {
      clearTimeout(timer);
      if (response?.success) {
        resolve(response);
      } else {
        reject(new Error(response?.message || 'Screen-share request failed'));
      }
    });
  });
}

function failureMessage(payload) {
  if (payload?.code === 'permission_denied') return 'Browser permission was denied. No screen was shared.';
  if (payload?.code === 'capture_unavailable') return 'Screen capture is not available in this browser.';
  if (payload?.code === 'connection_failed' || payload?.code === 'signaling_failed') {
    return 'The screen-share connection failed. You can continue chatting.';
  }
  return payload?.endReason || 'Screen sharing ended.';
}

export function useScreenShare({ conversationId, role, socket, connected }) {
  const [session, setSession] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [localSharing, setLocalSharing] = useState(false);
  const [sharingError, setSharingError] = useState('');
  const [busy, setBusy] = useState(false);
  const sessionRef = useRef(null);
  const socketRef = useRef(socket);
  const conversationRef = useRef(conversationId);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteCandidatesRef = useRef([]);
  const rtcConfigurationRef = useRef(null);
  const reportFailureRef = useRef(null);
  const failureReportedRef = useRef(false);
  const connectionTimerRef = useRef(null);
  const endRequestRef = useRef(false);

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  useEffect(() => {
    conversationRef.current = conversationId;
  }, [conversationId]);

  const cleanupPeer = useCallback(() => {
    clearTimeout(connectionTimerRef.current);
    connectionTimerRef.current = null;
    const peer = peerRef.current;
    peerRef.current = null;
    if (peer) {
      peer.ontrack = null;
      peer.onicecandidate = null;
      peer.onconnectionstatechange = null;
      peer.close();
    }
    const localStream = localStreamRef.current;
    localStreamRef.current = null;
    localStream?.getTracks().forEach((track) => track.stop());
    remoteCandidatesRef.current = [];
    setRemoteStream(null);
    setLocalSharing(false);
  }, []);

  const applySession = useCallback((incoming) => {
    const next = sessionFrom(incoming);
    if (!next?.id) return;
    if (
      String(next.conversationId || '') !== String(conversationRef.current || '') ||
      (
        sessionRef.current?.id &&
        String(sessionRef.current.id) !== String(next.id) &&
        OPEN_STATUSES.has(sessionRef.current.status)
      )
    ) {
      return;
    }
    if (String(sessionRef.current?.id || '') !== String(next.id)) {
      failureReportedRef.current = false;
      remoteCandidatesRef.current = [];
    }
    sessionRef.current = next;
    setSession(next);
    if (TERMINAL_STATUSES.has(next.status)) cleanupPeer();
  }, [cleanupPeer]);

  const joinSession = useCallback(async (sessionId) => {
    const currentSocket = socketRef.current;
    if (currentSocket?.connected) {
      await emitWithAck(currentSocket, 'screen-share:join', { sessionId });
    }
  }, []);

  const sendSignal = useCallback(async (sessionId, signal) => {
    await emitWithAck(socketRef.current, 'screen-share:signal', { sessionId, signal });
  }, []);

  const createPeer = useCallback((sessionId, rtcConfiguration, localStream) => {
    if (peerRef.current) return peerRef.current;
    if (typeof globalThis.RTCPeerConnection !== 'function') {
      throw new Error('WebRTC is not supported by this browser.');
    }
    const peer = new globalThis.RTCPeerConnection(rtcConfiguration || { iceServers: [] });
    peerRef.current = peer;

    if (role === 'customer' && localStream) {
      localStream.getVideoTracks().forEach((track) => peer.addTrack(track, localStream));
    }

    peer.onicecandidate = (event) => {
      if (!event.candidate) return;
      const candidate = typeof event.candidate.toJSON === 'function'
        ? event.candidate.toJSON()
        : {
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid,
            sdpMLineIndex: event.candidate.sdpMLineIndex,
            usernameFragment: event.candidate.usernameFragment,
          };
          void sendSignal(sessionId, { type: 'candidate', candidate }).catch(() => {
            void reportFailureRef.current?.('signaling_failed');
      });
    };

    peer.ontrack = (event) => {
      if (role !== 'agent' || event.track?.kind !== 'video') return;
      const stream = new globalThis.MediaStream();
      const sourceTracks = event.streams?.[0]?.getVideoTracks?.() || [event.track];
      sourceTracks.filter((track) => track.kind === 'video').forEach((track) => stream.addTrack(track));
      setRemoteStream(stream);
    };

    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') {
        clearTimeout(connectionTimerRef.current);
        connectionTimerRef.current = null;
        if (role === 'customer') {
          void emitWithAck(socketRef.current, 'screen-share:started', { sessionId })
            .then((response) => applySession(response.session))
            .catch((error) => setSharingError(error.message || 'Could not confirm the active screen share.'));
        }
      } else if (peer.connectionState === 'failed') {
        void reportFailureRef.current?.('connection_failed');
      } else if (peer.connectionState === 'disconnected') {
        setSharingError('Screen-share connection interrupted. Waiting to reconnect…');
        clearTimeout(connectionTimerRef.current);
        connectionTimerRef.current = setTimeout(() => {
          if (peerRef.current === peer && peer.connectionState === 'disconnected') {
            void reportFailureRef.current?.('connection_failed');
          }
        }, 8000);
      }
    };
    return peer;
  }, [applySession, role, sendSignal]);

  const reportFailure = useCallback(async (code) => {
    const current = sessionRef.current;
    if (!current?.id || failureReportedRef.current) return;
    failureReportedRef.current = true;
    setSharingError(failureMessage({ code }));
    try {
      let response;
      if (socketRef.current?.connected) {
        response = await emitWithAck(socketRef.current, 'screen-share:error', {
          sessionId: current.id,
          code,
        });
      } else {
        response = await screenShareService.error(current.id, code);
      }
      applySession(response.session);
    } catch (error) {
      setSharingError(`${failureMessage({ code })} ${error.message || 'The server could not record the failure.'}`);
    } finally {
      cleanupPeer();
    }
  }, [applySession, cleanupPeer]);
  reportFailureRef.current = reportFailure;

  const receiveSignal = useCallback(async (payload) => {
    const current = sessionRef.current;
    if (
      !current?.id ||
      String(payload?.sessionId || '') !== String(current.id) ||
      !payload.signal
    ) return;
    try {
      let peer = peerRef.current;
      if (!peer && role === 'agent') {
        peer = createPeer(current.id, rtcConfigurationRef.current, null);
      }
      if (!peer) return;
      const signal = payload.signal;
      if (signal.type === 'offer' && role === 'agent') {
        await peer.setRemoteDescription(signal.description);
        for (const candidate of remoteCandidatesRef.current.splice(0)) {
          await peer.addIceCandidate(candidate);
        }
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        await sendSignal(current.id, {
          type: 'answer',
          description: { type: peer.localDescription.type, sdp: peer.localDescription.sdp },
        });
        return;
      }
      if (signal.type === 'answer' && role === 'customer') {
        await peer.setRemoteDescription(signal.description);
        for (const candidate of remoteCandidatesRef.current.splice(0)) {
          await peer.addIceCandidate(candidate);
        }
        return;
      }
      if (signal.type === 'candidate') {
        if (!peer.remoteDescription) {
          remoteCandidatesRef.current.push(signal.candidate);
        } else {
          await peer.addIceCandidate(signal.candidate);
        }
      }
    } catch {
      await reportFailure('signaling_failed');
    }
  }, [createPeer, reportFailure, role, sendSignal]);

  const endScreenShare = useCallback(async (reason) => {
    const current = sessionRef.current;
    if (!current?.id || TERMINAL_STATUSES.has(current.status) || endRequestRef.current) {
      cleanupPeer();
      return;
    }
    endRequestRef.current = true;
    setBusy(true);
    cleanupPeer();
    try {
      const response = socketRef.current?.connected
        ? await emitWithAck(socketRef.current, 'screen-share:stop', {
            sessionId: current.id,
            reason,
          })
        : await screenShareService.end(current.id, reason);
      applySession(response.session);
      setSharingError('');
    } catch (error) {
      setSharingError(error.message || 'The screen-share session could not be ended.');
    } finally {
      setBusy(false);
      endRequestRef.current = false;
    }
  }, [applySession, cleanupPeer]);

  const requestScreenShare = useCallback(async () => {
    if (role !== 'agent' || !conversationId || busy) return;
    setBusy(true);
    setSharingError('');
    failureReportedRef.current = false;
    let createdSessionId = null;
    try {
      const response = socketRef.current?.connected
        ? await emitWithAck(socketRef.current, 'screen-share:request', { conversationId })
        : await screenShareService.request(conversationId);
      const next = sessionFrom(response);
      createdSessionId = next.id;
      rtcConfigurationRef.current = response.rtcConfiguration;
      applySession(next);
      if (socketRef.current?.connected) await joinSession(next.id);
      createPeer(next.id, response.rtcConfiguration, null);
    } catch (error) {
      let message = error.message || 'Could not request screen sharing.';
      if (createdSessionId) {
        try {
          await endScreenShare('agent_ended');
        } catch (endError) {
          message = `${message} ${endError.message || ''}`.trim();
        }
      }
      setSharingError(message);
    } finally {
      setBusy(false);
    }
  }, [applySession, busy, conversationId, createPeer, endScreenShare, joinSession, role]);

  const respondToRequest = useCallback(async (decision) => {
    const current = sessionRef.current;
    if (role !== 'customer' || !current?.id || current.status !== 'requested' || busy) return;
    setBusy(true);
    setSharingError('');
    if (decision === 'declined') {
      try {
        const response = socketRef.current?.connected
          ? await emitWithAck(socketRef.current, 'screen-share:decline', { sessionId: current.id })
          : await screenShareService.consent(current.id, 'declined');
        applySession(response.session);
      } catch (error) {
        setSharingError(error.message || 'Could not decline the screen-share request.');
      } finally {
        setBusy(false);
      }
      return;
    }

    let capturePromise;
    try {
      if (!globalThis.navigator?.mediaDevices?.getDisplayMedia) {
        capturePromise = Promise.reject(new Error('Screen capture is not available in this browser.'));
      } else {
        capturePromise = globalThis.navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
      }
    } catch (error) {
      capturePromise = Promise.reject(error);
    }
    const captureResultPromise = capturePromise.then(
      (stream) => ({ stream }),
      (error) => ({ error }),
    );

    let consentRecorded = false;
    let stream;
    const reportCaptureFailure = async (code) => {
      let message = failureMessage({ code });
      try {
        const currentSocket = socketRef.current;
        if (currentSocket?.connected) {
          const response = code === 'permission_denied'
            ? await emitWithAck(currentSocket, 'screen-share:permission', {
                sessionId: current.id,
                granted: false,
              })
            : await emitWithAck(currentSocket, 'screen-share:error', {
                sessionId: current.id,
                code,
              });
          applySession(response.session);
        } else if (code === 'permission_denied') {
          applySession((await screenShareService.permission(current.id, false)).session);
        } else {
          applySession((await screenShareService.error(current.id, code)).session);
        }
      } catch (recordError) {
        message = `${message} ${recordError.message || ''}`.trim();
      }
      cleanupPeer();
      setSharingError(message);
    };

    try {
      const consent = socketRef.current?.connected
        ? await emitWithAck(socketRef.current, 'screen-share:accept', { sessionId: current.id })
        : await screenShareService.consent(current.id, 'accepted');
      consentRecorded = true;
      applySession(consent.session);

      const captureResult = await captureResultPromise;
      if (captureResult.error) {
        const code = captureResult.error?.name === 'NotAllowedError'
          ? 'permission_denied'
          : 'capture_unavailable';
        await reportCaptureFailure(code);
        return;
      }
      stream = captureResult.stream;
      if (!stream?.getVideoTracks?.().length) {
        stream?.getTracks?.().forEach((track) => track.stop());
        await reportCaptureFailure('capture_unavailable');
        return;
      }

      const permission = socketRef.current?.connected
        ? await emitWithAck(socketRef.current, 'screen-share:permission', {
            sessionId: current.id,
            granted: true,
          })
        : await screenShareService.permission(current.id, true);
      applySession(permission.session);
      if (!socketRef.current?.connected) {
        stream.getTracks().forEach((track) => track.stop());
        await reportFailure('connection_failed');
        return;
      }

      await joinSession(current.id);
      localStreamRef.current = stream;
      setLocalSharing(true);
      stream.getVideoTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          void endScreenShare('customer_stopped');
        }, { once: true });
      });

      try {
        const peer = createPeer(current.id, consent.rtcConfiguration, stream);
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        await sendSignal(current.id, {
          type: 'offer',
          description: { type: peer.localDescription.type, sdp: peer.localDescription.sdp },
        });
      } catch (error) {
        await reportFailure('signaling_failed');
        setSharingError(`The screen-share connection could not be established. ${error.message || ''}`.trim());
      }
    } catch (error) {
      void capturePromise
        .then((pendingStream) => pendingStream?.getTracks?.().forEach((track) => track.stop()))
        .catch(() => {});
      stream?.getTracks?.().forEach((track) => track.stop());
      if (consentRecorded && !localStreamRef.current) {
        try {
          const response = socketRef.current?.connected
            ? await emitWithAck(socketRef.current, 'screen-share:stop', {
                sessionId: current.id,
                reason: 'customer_stopped',
              })
            : await screenShareService.end(current.id, 'customer_stopped');
          applySession(response.session);
        } catch (endError) {
          setSharingError(`${error.message || 'Screen sharing failed.'} ${endError.message || ''}`.trim());
        }
      } else {
        setSharingError(error.message || 'Could not accept the screen-share request.');
      }
      cleanupPeer();
    } finally {
      setBusy(false);
    }
  }, [
    applySession,
    busy,
    cleanupPeer,
    createPeer,
    endScreenShare,
    joinSession,
    reportFailure,
    role,
    sendSignal,
  ]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleRequested = (payload) => {
      if (
        role === 'customer' &&
        String(payload?.conversationId || '') === String(conversationId || '')
      ) {
        setSharingError('');
        applySession(payload);
      }
    };
    const handleConsent = (payload) => {
      if (payload?.id && String(payload.conversationId || '') === String(conversationId || '')) {
        applySession(payload);
      }
    };
    const handleStarted = (payload) => {
      if (payload?.id && String(payload.conversationId || '') === String(conversationId || '')) {
        applySession(payload);
      }
    };
    const handleEnded = (payload) => {
      if (payload?.id && String(payload.conversationId || '') === String(conversationId || '')) {
        applySession(payload);
        if (payload.endReason) {
          const endMessages = {
            customer_stopped: 'Customer stopped sharing.',
            agent_ended: 'Agent ended screen sharing.',
            request_expired: 'Screen-share request expired without customer approval.',
            participant_disconnected: 'Screen sharing ended after a participant disconnected.',
          };
          setSharingError(endMessages[payload.endReason] || 'Screen sharing ended.');
        }
      }
    };
    const handleError = (payload) => {
      if (payload?.id && String(payload.conversationId || '') === String(conversationId || '')) {
        applySession(payload);
        setSharingError(failureMessage(payload));
      }
    };
    socket.on('screen-share:requested', handleRequested);
    socket.on('screen-share:consent', handleConsent);
    socket.on('screen-share:signal', receiveSignal);
    socket.on('screen-share:started', handleStarted);
    socket.on('screen-share:ended', handleEnded);
    socket.on('screen-share:error', handleError);
    return () => {
      socket.off('screen-share:requested', handleRequested);
      socket.off('screen-share:consent', handleConsent);
      socket.off('screen-share:signal', receiveSignal);
      socket.off('screen-share:started', handleStarted);
      socket.off('screen-share:ended', handleEnded);
      socket.off('screen-share:error', handleError);
    };
  }, [applySession, conversationId, receiveSignal, role, socket]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleDisconnect = () => {
      const current = sessionRef.current;
      if (!current?.id || !OPEN_STATUSES.has(current.status)) return;
      cleanupPeer();
      const ended = {
        ...current,
        status: 'ended',
        endedAt: new Date(),
        endReason: 'participant_disconnected',
      };
      sessionRef.current = ended;
      setSession(ended);
      setSharingError('Screen sharing ended after the live connection was interrupted.');
    };
    socket.on('disconnect', handleDisconnect);
    return () => socket.off('disconnect', handleDisconnect);
  }, [cleanupPeer, socket]);

  const previousConversationIdRef = useRef(conversationId);
  useEffect(() => {
    const previousConversationId = previousConversationIdRef.current;
    if (
      previousConversationId &&
      String(previousConversationId) !== String(conversationId || '')
    ) {
      const current = sessionRef.current;
      if (current?.id && OPEN_STATUSES.has(current.status)) {
        const currentSocket = socketRef.current;
        if (currentSocket?.connected) {
          currentSocket.emit('screen-share:stop', {
            sessionId: current.id,
            reason: 'conversation_changed',
          });
        } else {
          void screenShareService.end(current.id, 'conversation_changed').catch((error) => {
            if (error?.status !== 409) {
              setSharingError(error.message || 'Could not end sharing for the previous conversation.');
            }
          });
        }
      }
      cleanupPeer();
      sessionRef.current = null;
      setSession(null);
      setSharingError('');
    }
    previousConversationIdRef.current = conversationId;
  }, [cleanupPeer, conversationId]);

  useEffect(() => {
    let cancelled = false;
    if (!conversationId || !['agent', 'customer'].includes(role)) {
      setSession(null);
      sessionRef.current = null;
      return undefined;
    }
    setSession(null);
    sessionRef.current = null;
    setSharingError('');
    screenShareService.current(conversationId).then(async (response) => {
      if (cancelled || !response.session) return;
      rtcConfigurationRef.current = response.rtcConfiguration;
      applySession(response.session);
      if (response.session.status !== 'requested') {
        const ended = socketRef.current?.connected
          ? await emitWithAck(socketRef.current, 'screen-share:stop', {
              sessionId: response.session.id,
              reason: 'page_refreshed',
            })
          : await screenShareService.end(response.session.id, 'page_refreshed');
        if (!cancelled) applySession(ended.session);
        return;
      }
      if (socketRef.current?.connected) await joinSession(response.session.id);
      if (role === 'agent') {
        createPeer(response.session.id, response.rtcConfiguration, null);
      }
    }).catch((error) => {
      if (!cancelled && error?.status !== 404) {
        setSharingError(error.message || 'Could not restore the screen-share request.');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [applySession, conversationId, createPeer, joinSession, role]);

  useEffect(() => {
    if (!connected || !socket || !session?.id || !OPEN_STATUSES.has(session.status)) return;
    socket.emit('screen-share:join', { sessionId: session.id });
  }, [connected, session?.id, session?.status, socket]);

  useEffect(() => {
    if (!connected || !conversationId || !sessionRef.current?.id) return;
    let cancelled = false;
    screenShareService.current(conversationId).then((response) => {
      if (cancelled) return;
      if (response.session) {
        applySession(response.session);
      } else if (sessionRef.current && OPEN_STATUSES.has(sessionRef.current.status)) {
        applySession({
          ...sessionRef.current,
          status: 'ended',
          endedAt: new Date(),
          endReason: 'participant_disconnected',
        });
        setSharingError('Screen sharing ended after the live connection was interrupted.');
      }
    }).catch((error) => {
      if (!cancelled) setSharingError(error.message || 'Could not restore the live screen-share connection.');
    });
    return () => {
      cancelled = true;
    };
  }, [applySession, connected, conversationId]);

  useEffect(() => () => {
    const current = sessionRef.current;
    const currentSocket = socketRef.current;
    if (current?.id && OPEN_STATUSES.has(current.status) && currentSocket?.connected) {
      currentSocket.emit('screen-share:stop', {
        sessionId: current.id,
        reason: 'page_refreshed',
      });
    }
    const peer = peerRef.current;
    if (peer) peer.close();
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  return {
    session,
    remoteStream,
    localSharing,
    sharingError,
    busy,
    requestScreenShare,
    respondToRequest,
    endScreenShare,
  };
}
