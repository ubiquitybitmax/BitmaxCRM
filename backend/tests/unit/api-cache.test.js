import { describe, expect, it } from "vitest";

const { createApp } = require("../../src/app.js");

describe("API cache policy", () => {
  it("returns fresh API responses instead of conditional 304 responses", async () => {
    const server = createApp().listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const address = server.address();
    const url = `http://127.0.0.1:${address.port}/api/health`;

    try {
      const response = await fetch(url, {
        headers: { "If-None-Match": '"cached-response"' },
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("etag")).toBeNull();
    } finally {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });
});
