import { describe, expect, it } from "vitest";
import {
  validateCreateTicket,
  validateCustomerTicketStatus,
  validateSendMessage,
  validateTicketId,
} from "../../src/modules/tickets/ticket.validation.js";

function runMiddleware(middleware, req) {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        resolve({ statusCode: this.statusCode, body });
      },
    };
    middleware(req, res, (error) => {
      if (error) {
        reject(error);
      } else {
        resolve({ statusCode: 200, req });
      }
    });
  });
}

describe("Stage 2 customer ticket validation", () => {
  it("accepts and normalizes valid ticket fields", async () => {
    const req = {
      body: {
        subject: "  Cannot log in  ",
        description: "  Password reset does not work.  ",
        priority: "high",
      },
    };

    const result = await runMiddleware(validateCreateTicket, req);
    expect(result.statusCode).toBe(200);
    expect(result.req.body).toEqual({
      subject: "Cannot log in",
      description: "Password reset does not work.",
      priority: "high",
    });
  });

  it("rejects customer messages containing only whitespace", async () => {
    const result = await runMiddleware(validateSendMessage, {
      body: { content: "   " },
    });
    expect(result.statusCode).toBe(400);
  });

  it("rejects malformed ticket IDs", async () => {
    const result = await runMiddleware(validateTicketId, {
      params: { id: "not-an-object-id" },
    });
    expect(result.statusCode).toBe(400);
  });

  it("rejects untrusted role and identity fields", async () => {
    const result = await runMiddleware(validateCreateTicket, {
      body: {
        subject: "Support request",
        description: "Please help with this issue.",
        tenantId: "507f1f77bcf86cd799439011",
        customerId: "507f1f77bcf86cd799439012",
        assignedAgentId: "507f1f77bcf86cd799439013",
      },
    });
    expect(result.statusCode).toBe(400);
  });

  it.each(["pending", "resolved"])("accepts customer status %s", async (status) => {
    const result = await runMiddleware(validateCustomerTicketStatus, {
      body: { status },
    });
    expect(result.statusCode).toBe(200);
    expect(result.req.body).toEqual({ status });
  });

  it("rejects customer status values outside pending and resolved", async () => {
    const result = await runMiddleware(validateCustomerTicketStatus, {
      body: { status: "closed" },
    });
    expect(result.statusCode).toBe(400);
  });
});
