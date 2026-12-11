import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { attachConversationHandlers } = require("../../src/config/socket.js");
const screenShareService = require("../../src/modules/screen-share/screen-share.service.js");
const { Tenant } = require("../../src/modules/tenants/tenant.model.js");

afterEach(() => {
  vi.restoreAllMocks();
});

beforeEach(() => {
  vi.spyOn(Tenant, "findById").mockReturnValue({
    select: vi.fn().mockResolvedValue({
      isActive: true,
      features: {},
    }),
  });
});

function makeSocket(user, rooms = []) {
  const handlers = new Map();
  const emitted = vi.fn();
  const socket = {
    data: { user },
    rooms: new Set(rooms),
    on: vi.fn((eventName, handler) => handlers.set(eventName, handler)),
    join: vi.fn(async (room) => socket.rooms.add(room)),
    leave: vi.fn(async (room) => socket.rooms.delete(room)),
    to: vi.fn(() => ({ emit: emitted })),
  };
  return { socket, handlers, emitted };
}

describe("private screen-share signaling", () => {
  it("rejects signaling events when screen sharing is disabled for the tenant", async () => {
    Tenant.findById.mockReturnValue({
      select: vi.fn().mockResolvedValue({
        isActive: true,
        features: { screenSharing: false },
      }),
    });
    const user = {
      userId: "507f1f77bcf86cd799439041",
      role: "agent",
      tenantId: "507f1f77bcf86cd799439042",
    };
    const { socket, handlers } = makeSocket(user);
    const createRequest = vi.spyOn(screenShareService, "createRequest");
    attachConversationHandlers(socket, { to: vi.fn() });
    const ack = vi.fn();

    await handlers.get("screen-share:request")({
      conversationId: "507f1f77bcf86cd799439043",
    }, ack);

    expect(ack).toHaveBeenCalledWith({
      success: false,
      message: "This feature is disabled for this company",
    });
    expect(createRequest).not.toHaveBeenCalled();
  });

  it("notifies only the target customer when an authorized agent requests sharing", async () => {
    const user = {
      userId: "507f1f77bcf86cd799439041",
      role: "agent",
      tenantId: "507f1f77bcf86cd799439042",
    };
    const session = {
      id: "507f1f77bcf86cd799439043",
      tenantId: user.tenantId,
      ticketId: "507f1f77bcf86cd799439044",
      conversationId: "507f1f77bcf86cd799439045",
      customerId: "507f1f77bcf86cd799439046",
      agentId: user.userId,
      status: "requested",
      requestExpiresAt: new Date(Date.now() + 60_000),
    };
    const request = { session, rtcConfiguration: { iceServers: [] } };
    const events = [];
    const { socket, handlers } = makeSocket(user);
    const io = {
      to(room) {
        return {
          emit(eventName, payload) {
            events.push({ room, eventName, payload });
          },
        };
      },
    };
    vi.spyOn(screenShareService, "createRequest").mockResolvedValue(request);
    attachConversationHandlers(socket, io);
    const ack = vi.fn();

    await handlers.get("screen-share:request")({
      conversationId: session.conversationId,
      customerId: "forged-customer-id",
      tenantId: "forged-tenant-id",
    }, ack);

    expect(socket.join).toHaveBeenCalledWith(`screen-share:${session.id}`);
    expect(events).toEqual([{
      room: `customer:${session.customerId}`,
      eventName: "screen-share:requested",
      payload: session,
    }]);
    expect(ack).toHaveBeenCalledWith({ success: true, ...request });
  });

  it("rejects unauthorized signaling without relaying SDP or ICE", async () => {
    const user = {
      userId: "507f1f77bcf86cd799439011",
      role: "customer",
      tenantId: "507f1f77bcf86cd799439012",
    };
    const { socket, handlers, emitted } = makeSocket(user, [
      "screen-share:507f1f77bcf86cd799439013",
    ]);
    vi.spyOn(screenShareService, "assertSignalAllowed").mockRejectedValue(
      Object.assign(new Error("You are not authorized"), { statusCode: 403 }),
    );
    attachConversationHandlers(socket, { to: vi.fn() });
    const ack = vi.fn();

    await handlers.get("screen-share:signal")({
      sessionId: "507f1f77bcf86cd799439013",
      signal: {
        type: "offer",
        description: { type: "offer", sdp: "private SDP" },
      },
    }, ack);

    expect(ack).toHaveBeenCalledWith({ success: false, message: "You are not authorized" });
    expect(socket.to).not.toHaveBeenCalled();
    expect(emitted).not.toHaveBeenCalled();
  });

  it("relays an authorized WebRTC offer only to that private session room", async () => {
    const user = {
      userId: "507f1f77bcf86cd799439021",
      role: "agent",
      tenantId: "507f1f77bcf86cd799439022",
    };
    const sessionId = "507f1f77bcf86cd799439023";
    const { socket, handlers, emitted } = makeSocket(user, [`screen-share:${sessionId}`]);
    vi.spyOn(screenShareService, "assertSignalAllowed").mockResolvedValue({
      _id: sessionId,
    });
    attachConversationHandlers(socket, { to: vi.fn() });
    const ack = vi.fn();

    await handlers.get("screen-share:signal")({
      sessionId,
      signal: {
        type: "answer",
        description: { type: "answer", sdp: "session SDP" },
      },
    }, ack);

    expect(socket.to).toHaveBeenCalledWith(`screen-share:${sessionId}`);
    expect(emitted).toHaveBeenCalledWith("screen-share:signal", {
      sessionId,
      signal: {
        type: "answer",
        description: { type: "answer", sdp: "session SDP" },
      },
    });
    expect(ack).toHaveBeenCalledWith({ success: true });
  });

  it("rejects malformed or oversized signaling payloads", async () => {
    const user = {
      userId: "507f1f77bcf86cd799439031",
      role: "agent",
      tenantId: "507f1f77bcf86cd799439032",
    };
    const sessionId = "507f1f77bcf86cd799439033";
    const { socket, handlers } = makeSocket(user, [`screen-share:${sessionId}`]);
    vi.spyOn(screenShareService, "assertSignalAllowed").mockResolvedValue({ _id: sessionId });
    attachConversationHandlers(socket, { to: vi.fn() });
    const ack = vi.fn();

    await handlers.get("screen-share:signal")({
      sessionId,
      signal: { type: "offer", description: { type: "offer", sdp: "x".repeat(120001) } },
    }, ack);

    expect(ack).toHaveBeenCalledWith({
      success: false,
      message: "Invalid WebRTC session description",
    });
    expect(socket.to).not.toHaveBeenCalled();
  });
});
