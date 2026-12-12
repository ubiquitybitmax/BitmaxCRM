"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.corsOptions = void 0;
const env_1 = require("./env");
const allowedOrigins = new Set(env_1.env.clientUrls.map((origin) => new URL(origin).origin));
function normalizeOrigin(origin) {
    try {
        return new URL(origin).origin;
    }
    catch {
        return null;
    }
}
exports.corsOptions = {
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(normalizeOrigin(origin))) {
            callback(null, true);
            return;
        }
        callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    optionsSuccessStatus: 204,
};
//# sourceMappingURL=cors.js.map