import { describe, expect, it } from "vitest";

const { execFileSync } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");
const { createApp } = require("../../src/app.js");
const { corsOptions } = require("../../src/config/cors.js");
const { createSocketServer } = require("../../src/config/socket.js");

describe("production CORS configuration", () => {
  it("allows credentialed preflight requests for auth endpoints", async () => {
    const server = createApp().listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      for (const [path, method] of [
        ["/api/auth/login", "POST"],
        ["/api/auth/me", "GET"],
      ]) {
        const response = await fetch(`${baseUrl}${path}`, {
          method: "OPTIONS",
          headers: {
            Origin: "https://bitmaxcrm-frontend.vercel.app",
            "Access-Control-Request-Method": method,
            "Access-Control-Request-Headers": "authorization,content-type",
          },
        });

        expect(response.status).toBe(204);
        expect(response.headers.get("access-control-allow-origin"))
          .toBe("https://bitmaxcrm-frontend.vercel.app");
        expect(response.headers.get("access-control-allow-credentials")).toBe("true");
        expect(response.headers.get("access-control-allow-methods"))
          .toContain("GET,POST,PUT,PATCH,DELETE,OPTIONS");
        expect(response.headers.get("access-control-allow-headers"))
          .toContain("Authorization");
        expect(response.headers.get("access-control-allow-headers"))
          .toContain("Content-Type");
      }
    } finally {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it("rejects origins outside the explicit allowlist", async () => {
    const result = await new Promise((resolve) => {
      corsOptions.origin("https://untrusted.example", (error, allowed) => {
        resolve({ error, allowed });
      });
    });

    expect(result.error).toBeInstanceOf(Error);
    expect(result.allowed).toBeUndefined();
  });

  it("normalizes a trailing slash in configured origins", () => {
    const configPath = path.join(process.cwd(), "src", "config", "env.js");
    const script = `const { env } = require(${JSON.stringify(configPath)}); process.stdout.write(JSON.stringify(env.clientUrls));`;
    const configuredOrigins = execFileSync(process.execPath, ["-e", script], {
      encoding: "utf8",
      env: {
        ...process.env,
        NODE_ENV: "production",
        CLIENT_URL: "https://bitmaxcrm-frontend.vercel.app/",
      },
    });

    expect(JSON.parse(configuredOrigins)).toEqual([
      "https://bitmaxcrm-frontend.vercel.app",
    ]);
  });

  it("compares allowed origins without a trailing slash", async () => {
    const result = await new Promise((resolve) => {
      corsOptions.origin("https://bitmaxcrm-frontend.vercel.app/", (error, allowed) => {
        resolve({ error, allowed });
      });
    });

    expect(result.error).toBeNull();
    expect(result.allowed).toBe(true);
  });

  it("allows credentialed Socket.IO preflights for the production origin", async () => {
    const server = http.createServer();
    const io = createSocketServer(server);
    await new Promise((resolve) => server.listen(0, resolve));
    const address = server.address();

    try {
      const response = await fetch(
        `http://127.0.0.1:${address.port}/socket.io/?EIO=4&transport=polling`,
        {
          method: "OPTIONS",
          headers: {
            Origin: "https://bitmaxcrm-frontend.vercel.app",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization,content-type",
          },
        },
      );

      expect(response.status).toBe(204);
      expect(response.headers.get("access-control-allow-origin"))
        .toBe("https://bitmaxcrm-frontend.vercel.app");
      expect(response.headers.get("access-control-allow-credentials")).toBe("true");
      const allowedHeaders = response.headers.get("access-control-allow-headers");
      expect(allowedHeaders.toLowerCase()).toContain("authorization");
    } finally {
      await new Promise((resolve) => io.close(resolve));
    }
  });
});
