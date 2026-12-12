"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, "../../.env") });
const fallbackSecret = process.env.JWT_SECRET || '';
const parseUrlList = (value) => (value || '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean);
const normalizeOrigin = (value) => new URL(value).origin;
const nodeEnv = process.env.NODE_ENV || 'development';
const productionClientOrigin = 'https://bitmaxcrm-frontend.vercel.app';
const developmentClientOrigins = nodeEnv === 'production'
    ? []
    : ['http://localhost:5173', 'http://localhost:3000'];
const configuredClientUrls = parseUrlList(process.env.CLIENT_URL)
    .map(normalizeOrigin)
    .filter((url) => nodeEnv !== 'production' || !/^http:\/\/localhost(?::\d+)?$/.test(url));
exports.env = {
    nodeEnv,
    port: Number(process.env.PORT || 5000),
    dnsServers: (process.env.DNS_SERVERS || '')
        .split(',')
        .map((server) => server.trim())
        .filter(Boolean),
    mongodbUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/crm-bitmax',
    redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
    jwtSecret: fallbackSecret,
    jwtAccessSecret: process.env.JWT_ACCESS_SECRET || fallbackSecret,
    jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || (fallbackSecret ? `${fallbackSecret}_refresh` : ''),
    jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '15d',
    clientUrls: [...new Set([
        productionClientOrigin,
        ...developmentClientOrigins,
        ...configuredClientUrls,
    ].map(normalizeOrigin))],
    email: {
        provider: (process.env.EMAIL_PROVIDER || '').trim().toLowerCase(),
        fromEmail: process.env.EMAIL_FROM || process.env.SMTP_USER || '',
    },
    smtp: {
        host: process.env.SMTP_HOST || '',
        port: Number(process.env.SMTP_PORT || 465),
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || '',
    },
    emailWorker: {
        maxAttempts: Math.max(Number(process.env.EMAIL_MAX_ATTEMPTS || 5), 1),
        retryDelayMs: Math.max(Number(process.env.EMAIL_RETRY_DELAY_MS || 60000), 1000),
        intervalMs: Math.max(Number(process.env.EMAIL_WORKER_INTERVAL_MS || 5000), 1000),
    },
    screenShare: {
        stunUrls: parseUrlList(process.env.SCREEN_SHARE_STUN_URLS || 'stun:stun.l.google.com:19302'),
        turnUrls: parseUrlList(process.env.SCREEN_SHARE_TURN_URLS || ''),
        turnUsername: process.env.SCREEN_SHARE_TURN_USERNAME || '',
        turnCredential: process.env.SCREEN_SHARE_TURN_CREDENTIAL || '',
    },
    clientUrl: process.env.CLIENT_URL?.split(',')[0]?.trim() || 'http://localhost:5173',
    uploadDir: process.env.UPLOAD_DIR || './uploads',
};
//# sourceMappingURL=env.js.map