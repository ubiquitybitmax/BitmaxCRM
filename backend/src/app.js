"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const cors_2 = require("./config/cors");
const env_1 = require("./config/env");
const error_middleware_1 = require("./middleware/error.middleware");
const auth_routes_1 = __importDefault(require("./modules/auth/auth.routes"));
const ticket_routes_1 = __importDefault(require("./modules/tickets/ticket.routes"));
const agent_routes_1 = __importDefault(require("./modules/users/agent.routes"));
const supervisor_routes_1 = __importDefault(require("./modules/users/supervisor.routes"));
const tenant_admin_routes_1 = __importDefault(require("./modules/tenants/tenant-admin.routes"));
const super_admin_routes_1 = __importDefault(require("./modules/super-admin/super-admin.routes"));
const screen_share_routes_1 = require("./modules/screen-share/screen-share.routes");
const ApiError_1 = require("./utils/ApiError");
const cookies_1 = require("./utils/cookies");
function csrfCookieGuard(req, _res, next) {
    const unsafeMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
    if (!unsafeMethods.includes(req.method)) {
        next();
        return;
    }
    const hasSessionCookie = Boolean(req.cookies?.[cookies_1.ACCESS_COOKIE_NAME] || req.cookies?.[cookies_1.REFRESH_COOKIE_NAME]);
    const hasBearerHeader = Boolean(req.headers.authorization && req.headers.authorization.startsWith('Bearer '));
    if (!hasSessionCookie || hasBearerHeader) {
        next();
        return;
    }
    const origin = req.headers.origin;
    const hasCustomHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
    if (origin && !env_1.env.clientUrls.includes(origin)) {
        next(new ApiError_1.ApiError('CSRF validation failed: origin not allowed', 403));
        return;
    }
    if (!origin && !hasCustomHeader) {
        next(new ApiError_1.ApiError('CSRF validation failed: missing origin or X-Requested-With header', 403));
        return;
    }
    next();
}
function createApp() {
    const app = (0, express_1.default)();
    if (process.env.RENDER === 'true') {
        // Render adds one proxy hop; ignore forwarded headers in direct/local runs.
        app.set('trust proxy', 1);
    }
    app.set('etag', false);
    app.use((0, helmet_1.default)());
    app.use((0, cors_1.default)(cors_2.corsOptions));
    app.use((0, cookie_parser_1.default)());
    app.use(express_1.default.json());
    app.use(express_1.default.urlencoded({ extended: true }));
    app.use('/api', (_req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });
    app.use(csrfCookieGuard);
    app.get('/api/health', (_req, res) => {
        res.status(200).json({
            success: true,
            message: 'CRM Bitmax backend is running',
            timestamp: new Date().toISOString(),
        });
    });
    app.use('/api/auth', auth_routes_1.default);
    app.use('/api/tickets', ticket_routes_1.default);
    app.use('/api/agent', agent_routes_1.default);
    app.use('/api/supervisor', supervisor_routes_1.default);
    app.use('/api/tenant-admin', tenant_admin_routes_1.default);
    app.use('/api/super-admin', super_admin_routes_1.default);
    app.use('/api/conversations', screen_share_routes_1.conversationRouter);
    app.use('/api/screen-share', screen_share_routes_1.sessionRouter);
    app.use(error_middleware_1.errorHandler);
    return app;
}
//# sourceMappingURL=app.js.map