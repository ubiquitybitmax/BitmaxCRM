"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.signAccessToken = signAccessToken;
exports.verifyAccessToken = verifyAccessToken;
exports.signRefreshToken = signRefreshToken;
exports.verifyRefreshToken = verifyRefreshToken;
exports.hashToken = hashToken;
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const ApiError_1 = require("./ApiError");
function getAccessSecret() {
    const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || env_1.env.jwtAccessSecret;
    if (!secret) {
        throw new ApiError_1.ApiError('JWT_ACCESS_SECRET is not configured', 500);
    }
    return secret;
}
function getRefreshSecret() {
    const base = process.env.JWT_SECRET || env_1.env.jwtSecret;
    const secret = process.env.JWT_REFRESH_SECRET ||
        (base ? `${base}_refresh` : '') ||
        env_1.env.jwtRefreshSecret;
    if (!secret) {
        throw new ApiError_1.ApiError('JWT_REFRESH_SECRET is not configured', 500);
    }
    return secret;
}
function signAccessToken(payload) {
    const expiresIn = (process.env.JWT_ACCESS_EXPIRES_IN || env_1.env.jwtAccessExpiresIn);
    return jsonwebtoken_1.default.sign({ ...payload, type: 'access' }, getAccessSecret(), { expiresIn });
}
function verifyAccessToken(token) {
    const decoded = jsonwebtoken_1.default.verify(token, getAccessSecret());
    if (!decoded || !decoded.userId || !decoded.role || decoded.type !== 'access') {
        throw new ApiError_1.ApiError('Invalid access token payload', 401);
    }
    return {
        userId: decoded.userId,
        role: decoded.role,
        tenantId: decoded.tenantId ?? null,
        type: 'access',
    };
}
function signRefreshToken(payload) {
    const expiresIn = (process.env.JWT_REFRESH_EXPIRES_IN || env_1.env.jwtRefreshExpiresIn);
    const jti = crypto_1.default.randomBytes(16).toString('hex');
    return jsonwebtoken_1.default.sign({ ...payload, jti, type: 'refresh' }, getRefreshSecret(), { expiresIn });
}
function verifyRefreshToken(token) {
    const decoded = jsonwebtoken_1.default.verify(token, getRefreshSecret());
    if (!decoded ||
        !decoded.userId ||
        !decoded.role ||
        !decoded.familyId ||
        !decoded.jti ||
        decoded.type !== 'refresh') {
        throw new ApiError_1.ApiError('Invalid refresh token payload', 401);
    }
    return {
        userId: decoded.userId,
        role: decoded.role,
        tenantId: decoded.tenantId ?? null,
        familyId: decoded.familyId,
        jti: decoded.jti,
        type: 'refresh',
    };
}
function hashToken(rawToken) {
    return crypto_1.default.createHash('sha256').update(rawToken).digest('hex');
}
//# sourceMappingURL=jwt.js.map