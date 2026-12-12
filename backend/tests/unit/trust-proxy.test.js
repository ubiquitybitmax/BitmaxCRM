import { afterEach, describe, expect, it } from 'vitest';

const { createApp } = require('../../src/app.js');
const { loginRateLimiter } = require('../../src/middleware/rate-limit.middleware.js');
const originalRenderValue = process.env.RENDER;

afterEach(() => {
    if (originalRenderValue === undefined) {
        delete process.env.RENDER;
    } else {
        process.env.RENDER = originalRenderValue;
    }
});

describe('Render proxy configuration', () => {
    it('does not trust forwarded headers outside Render', () => {
        delete process.env.RENDER;

        expect(createApp().get('trust proxy')).toBe(false);
    });

    it('trusts exactly the Render proxy hop', () => {
        process.env.RENDER = 'true';
        const app = createApp();

        expect(app.get('trust proxy')).toBe(1);
        const trustProxy = app.get('trust proxy fn');
        expect(trustProxy('127.0.0.1', 0)).toBe(true);
        expect(trustProxy('198.51.100.20', 1)).toBe(false);
    });

    it('rate limits by the client address added by the trusted proxy', async () => {
        process.env.RENDER = 'true';
        const app = createApp();
        app.post('/__test-rate-limit', loginRateLimiter, (_req, res) => {
            res.sendStatus(401);
        });

        const server = app.listen(0);
        await new Promise((resolve) => server.once('listening', resolve));
        const address = server.address();
        const endpoint = `http://127.0.0.1:${address.port}/__test-rate-limit`;
        const clientIpOctet = Math.floor(Math.random() * 253) + 1;
        const actualClientIp = `203.0.113.${clientIpOctet}`;
        const otherClientIp = `203.0.113.${clientIpOctet + 1}`;
        const sendRequest = async (forwardedFor) => {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'X-Forwarded-For': forwardedFor },
            });
            await response.arrayBuffer();
            return response.status;
        };

        try {
            for (let attempt = 0; attempt < 10; attempt += 1) {
                expect(await sendRequest(`192.0.2.10, ${actualClientIp}`)).toBe(401);
            }

            expect(await sendRequest(`192.0.2.11, ${actualClientIp}`)).toBe(429);
            expect(await sendRequest(`192.0.2.10, ${otherClientIp}`)).toBe(401);
        } finally {
            await new Promise((resolve, reject) => {
                server.close((error) => (error ? reject(error) : resolve()));
            });
        }
    });
});
