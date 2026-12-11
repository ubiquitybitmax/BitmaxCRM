"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorHandler = errorHandler;
const env_1 = require("../config/env");
const ApiError_1 = require("../utils/ApiError");
function errorHandler(err, _req, res, _next) {
    const statusCode = err instanceof ApiError_1.ApiError ? err.statusCode : 500;
    const message = err instanceof ApiError_1.ApiError
        ? err.message
        : env_1.env.nodeEnv === 'development'
            ? err.message || 'Internal Server Error'
            : 'Internal Server Error';
    if (statusCode >= 500) {
        console.error('Server error:', err);
    }
    res.status(statusCode).json({
        success: false,
        message,
        ...(env_1.env.nodeEnv === 'development' && { stack: err.stack }),
    });
}
//# sourceMappingURL=error.middleware.js.map