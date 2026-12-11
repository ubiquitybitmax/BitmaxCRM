import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useScreenShare } from '../hooks/useScreenShare';
import { ScreenSharePanel } from '../features/support/ScreenSharePanel';
import { screenShareService } from '../services/screenShare.service';

vi.mock('../services/screenShare.service', () => ({
  screenShareService: {
    current: vi.fn(),
    request: vi.fn(),
    consent: vi.fn(),
    permission: vi.fn(),
    error: vi.fn(),
    end: vi.fn(),
  },
}));

const request = {
  id: '507f1f77bcf86cd799439011',
  tenantId: '507f1f77bcf86cd799439012',
  ticketId: '507f1f77bcf86cd799439013',
  conversationId: '507f1f77bcf86cd799439014',
  customerId: '507f1f77bcf86cd799439015',
  agentId: '507f1f77bcf86cd799439016',
  status: 'requested',
  requestExpiresAt: new Date(Date.now() + 60_000),
};

function makeSocket() {
  const listeners = new Map();
  const socket = {
    connected: true,
    emit: vi.fn((eventName, payload, ack) => {
      if (eventName === 'screen-share:accept') {
        ack({
          success: true,
          session: { ...request, status: 'accepted', consentAt: new Date() },
          rtcConfiguration: { iceServers: [] },
        });
      } else if (eventName === 'screen-share:permission') {
        ack({
          success: true,
          session: {
            ...request,
            status: payload.granted ? 'connecting' : 'failed',
            endReason: payload.granted ? '' : 'permission_denied',
          },
          rtcConfiguration: { iceServers: [] },
        });
      } else if (eventName === 'screen-share:stop') {
        ack?.({
          success: true,
          session: { ...request, status: 'ended', endReason: payload.reason },
        });
      } else {
        ack?.({ success: true });
      }
    }),
    on: vi.fn((eventName, handler) => listeners.set(eventName, handler)),
    off: vi.fn((eventName) => listeners.delete(eventName)),
    trigger: (eventName, payload) => listeners.get(eventName)?.(payload),
  };
  return socket;
}

function CustomerScreenShare({ socket }) {
  const state = useScreenShare({
    conversationId: request.conversationId,
    role: 'customer',
    socket,
    connected: true,
  });
  return (
    <ScreenSharePanel
      role="customer"
      canRequest={false}
      {...state}
    />
  );
}

function AgentScreenShare({ socket, conversationId }) {
  const state = useScreenShare({
    conversationId,
    role: 'agent',
    socket,
    connected: true,
  });
  return (
    <ScreenSharePanel
      role="agent"
      canRequest
      {...state}
    />
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('customer screen-share consent', () => {
  it('does not create a peer or send media when browser capture permission is denied', async () => {
    screenShareService.current.mockResolvedValue({
      success: true,
      session: request,
      rtcConfiguration: { iceServers: [] },
    });
    const getDisplayMedia = vi.fn().mockRejectedValue(
      new DOMException('Permission denied', 'NotAllowedError'),
    );
    Object.defineProperty(globalThis.navigator, 'mediaDevices', {
      configurable: true,
      value: { getDisplayMedia },
    });
    const peerConnection = vi.fn();
    vi.stubGlobal('RTCPeerConnection', peerConnection);
    const socket = makeSocket();

    render(<CustomerScreenShare socket={socket} />);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/cannot control your computer/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Accept Screen Share' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/permission was denied/i);
    });
    expect(getDisplayMedia).toHaveBeenCalledWith({ video: true, audio: false });
    expect(socket.emit).toHaveBeenCalledWith(
      'screen-share:accept',
      { sessionId: request.id },
      expect.any(Function),
    );
    expect(socket.emit).toHaveBeenCalledWith(
      'screen-share:permission',
      { sessionId: request.id, granted: false },
      expect.any(Function),
    );
    expect(peerConnection).not.toHaveBeenCalled();
    expect(socket.emit.mock.calls.some(([eventName]) => eventName === 'screen-share:signal')).toBe(false);
  });

  it('sends video-only WebRTC media after consent and stops tracks when the customer ends sharing', async () => {
    screenShareService.current.mockResolvedValue({
      success: true,
      session: request,
      rtcConfiguration: { iceServers: [] },
    });
    const track = {
      kind: 'video',
      addEventListener: vi.fn(),
      stop: vi.fn(),
    };
    const stream = {
      getVideoTracks: () => [track],
      getTracks: () => [track],
    };
    const getDisplayMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(globalThis.navigator, 'mediaDevices', {
      configurable: true,
      value: { getDisplayMedia },
    });
    const peer = {
      connectionState: 'new',
      addTrack: vi.fn(),
      createOffer: vi.fn(async () => ({ type: 'offer', sdp: 'customer-screen-sdp' })),
      setLocalDescription: vi.fn(async function setLocalDescription(description) {
        this.localDescription = description;
      }),
      close: vi.fn(),
    };
    const peerConnection = vi.fn(function RTCPeerConnection() {
      return peer;
    });
    vi.stubGlobal('RTCPeerConnection', peerConnection);
    const socket = makeSocket();

    render(<CustomerScreenShare socket={socket} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Accept Screen Share' }));

    expect(await screen.findByRole('button', { name: 'Stop Sharing' })).toBeInTheDocument();
    await waitFor(() => {
      expect(socket.emit).toHaveBeenCalledWith(
        'screen-share:signal',
        {
          sessionId: request.id,
          signal: {
            type: 'offer',
            description: { type: 'offer', sdp: 'customer-screen-sdp' },
          },
        },
        expect.any(Function),
      );
    });
    expect(peer.addTrack).toHaveBeenCalledTimes(1);
    expect(peer.addTrack).toHaveBeenCalledWith(track, stream);

    fireEvent.click(screen.getByRole('button', { name: 'Stop Sharing' }));
    await waitFor(() => expect(track.stop).toHaveBeenCalled());
    expect(peer.close).toHaveBeenCalled();
  });

  it('clears the previous customer video when the agent switches conversations', async () => {
    const firstConversation = '507f1f77bcf86cd799439051';
    const secondConversation = '507f1f77bcf86cd799439052';
    const agentRequest = {
      ...request,
      conversationId: firstConversation,
    };
    screenShareService.current.mockImplementation(async (conversationId) => (
      conversationId === firstConversation
        ? { session: agentRequest, rtcConfiguration: { iceServers: [] } }
        : { session: null }
    ));
    const videoTrack = { kind: 'video' };
    const remoteInputStream = { getVideoTracks: () => [videoTrack] };
    const peer = {
      connectionState: 'new',
      addTrack: vi.fn(),
      close: vi.fn(),
    };
    vi.stubGlobal('RTCPeerConnection', vi.fn(function RTCPeerConnection() {
      return peer;
    }));
    vi.stubGlobal('MediaStream', class FakeMediaStream {
      constructor() {
        this.tracks = [];
      }

      addTrack(track) {
        this.tracks.push(track);
      }

      getVideoTracks() {
        return this.tracks;
      }
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const socket = makeSocket();
    const view = render(
      <AgentScreenShare socket={socket} conversationId={firstConversation} />,
    );

    await screen.findByText(/Waiting for customer approval/i);
    act(() => {
      peer.ontrack({
        track: videoTrack,
        streams: [remoteInputStream],
      });
    });
    expect(await screen.findByLabelText('Customer shared screen')).toBeInTheDocument();

    view.rerender(
      <AgentScreenShare socket={socket} conversationId={secondConversation} />,
    );

    await waitFor(() => {
      expect(screen.queryByLabelText('Customer shared screen')).not.toBeInTheDocument();
    });
    expect(peer.close).toHaveBeenCalled();
    expect(socket.emit).toHaveBeenCalledWith(
      'screen-share:stop',
      { sessionId: agentRequest.id, reason: 'conversation_changed' },
    );
  });

  it('immediately closes local capture and the peer connection on socket disconnect', async () => {
    screenShareService.current.mockResolvedValue({
      success: true,
      session: request,
      rtcConfiguration: { iceServers: [] },
    });
    const track = {
      kind: 'video',
      addEventListener: vi.fn(),
      stop: vi.fn(),
    };
    const stream = {
      getVideoTracks: () => [track],
      getTracks: () => [track],
    };
    Object.defineProperty(globalThis.navigator, 'mediaDevices', {
      configurable: true,
      value: { getDisplayMedia: vi.fn().mockResolvedValue(stream) },
    });
    const peer = {
      connectionState: 'new',
      addTrack: vi.fn(),
      createOffer: vi.fn(async () => ({ type: 'offer', sdp: 'screen-sdp' })),
      setLocalDescription: vi.fn(async function setLocalDescription(description) {
        this.localDescription = description;
      }),
      close: vi.fn(),
    };
    vi.stubGlobal('RTCPeerConnection', vi.fn(function RTCPeerConnection() {
      return peer;
    }));
    const socket = makeSocket();
    render(<CustomerScreenShare socket={socket} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Accept Screen Share' }));
    expect(await screen.findByRole('button', { name: 'Stop Sharing' })).toBeInTheDocument();

    act(() => socket.trigger('disconnect', 'transport close'));

    await waitFor(() => {
      expect(track.stop).toHaveBeenCalled();
      expect(peer.close).toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(/connection was interrupted/i);
    });
    expect(screen.queryByRole('button', { name: 'Stop Sharing' })).not.toBeInTheDocument();
  });
});
