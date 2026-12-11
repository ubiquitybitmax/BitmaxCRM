import { useEffect, useRef } from 'react';

const TERMINAL_STATUSES = new Set(['declined', 'failed', 'ended']);

function statusMessage(session, role) {
  if (!session) return '';
  if (session.status === 'requested') {
    return role === 'agent'
      ? 'Request sent. Waiting for customer approval.'
      : 'Your agent is requesting permission to view your screen.';
  }
  if (session.status === 'accepted') {
    return role === 'agent'
      ? 'Customer accepted. Waiting for browser permission.'
      : 'Choose what to share in your browser’s screen picker.';
  }
  if (session.status === 'connecting') return 'Screen-share connection is starting…';
  if (session.status === 'active') return 'Screen sharing is active.';
  if (session.status === 'declined') return 'Customer declined screen sharing.';
  if (session.status === 'failed') {
    return session.endReason === 'permission_denied'
      ? 'Customer denied browser screen-capture permission.'
      : 'The screen-share connection failed.';
  }
  if (session.status === 'ended') {
    if (session.endReason === 'request_expired') return 'Screen-share request expired without customer approval.';
    if (session.endReason === 'participant_disconnected') return 'Screen sharing ended after a participant disconnected.';
    if (session.endReason === 'customer_stopped') return 'Customer stopped sharing.';
    if (session.endReason === 'agent_ended') return 'Agent ended screen sharing.';
    return 'Screen sharing ended.';
  }
  return '';
}

export function ScreenSharePanel({
  role,
  canRequest,
  session,
  remoteStream,
  localSharing,
  busy,
  sharingError,
  requestScreenShare,
  respondToRequest,
  endScreenShare,
}) {
  const videoRef = useRef(null);
  const currentStatus = session?.status;
  const isOpen = currentStatus && !TERMINAL_STATUSES.has(currentStatus);
  const customerShareOpen = ['connecting', 'active'].includes(currentStatus);

  useEffect(() => {
    if (!videoRef.current) return undefined;
    videoRef.current.srcObject = remoteStream || null;
    if (remoteStream) {
      const playPromise = videoRef.current.play();
      if (playPromise?.catch) void playPromise.catch(() => {});
    }
    return () => {
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [remoteStream]);

  if (role === 'customer') {
    return (
      <section className="screen-share-panel" aria-label="Screen sharing">
        {session?.status === 'requested' && (
          <div className="screen-share-request" role="dialog" aria-labelledby="screen-share-request-title">
            <div>
              <p className="eyebrow">Customer consent required</p>
              <h3 id="screen-share-request-title">Your agent requested screen sharing</h3>
              <p>
                If you accept, your browser will let you choose a screen, window, or tab.
                The agent can view it but cannot control your computer. Nothing is recorded.
              </p>
            </div>
            <div className="screen-share-actions">
              <button
                className="btn-primary"
                type="button"
                disabled={busy}
                onClick={() => void respondToRequest('accepted')}
              >
                {busy ? 'Waiting…' : 'Accept Screen Share'}
              </button>
              <button
                className="btn-secondary"
                type="button"
                disabled={busy}
                onClick={() => void respondToRequest('declined')}
              >
                Decline
              </button>
            </div>
          </div>
        )}
        {session && session.status !== 'requested' && !localSharing && (
          <p className="screen-share-status" role="status">{statusMessage(session, role)}</p>
        )}
        {(localSharing || customerShareOpen) && (
          <div className="screen-share-active screen-share-customer" role="status">
            <span>
              <strong>{localSharing ? 'Screen sharing is on.' : 'Screen sharing is connecting.'}</strong> Your agent can view the selected screen, but cannot control your computer.
            </span>
            <button
              className="btn-danger"
              type="button"
              disabled={busy}
              onClick={() => void endScreenShare('customer_stopped')}
            >
              Stop Sharing
            </button>
          </div>
        )}
        {sharingError && <p className="screen-share-error" role="alert">{sharingError}</p>}
      </section>
    );
  }

  if (role !== 'agent') return null;

  return (
    <section className="screen-share-panel" aria-label="Customer screen sharing">
      <div className="screen-share-toolbar">
        <div>
          <p className="eyebrow">View-only support</p>
          <p className="screen-share-status" role="status">
            {statusMessage(session, role) || 'Request customer screen sharing when visual guidance is needed.'}
          </p>
        </div>
        {canRequest && (!isOpen || TERMINAL_STATUSES.has(currentStatus)) && (
          <button
            className="btn-secondary"
            type="button"
            disabled={busy}
            onClick={() => void requestScreenShare()}
          >
            {busy ? 'Sending request…' : 'Request Screen Share'}
          </button>
        )}
        {isOpen && (
          <button
            className="btn-danger"
            type="button"
            disabled={busy}
            onClick={() => void endScreenShare('agent_ended')}
          >
            End Screen Share
          </button>
        )}
      </div>
      {remoteStream && (
        <div className="screen-share-viewer">
          <video ref={videoRef} autoPlay muted playsInline aria-label="Customer shared screen" />
          <p>Live customer screen · view only</p>
        </div>
      )}
      {sharingError && <p className="screen-share-error" role="alert">{sharingError}</p>}
    </section>
  );
}
