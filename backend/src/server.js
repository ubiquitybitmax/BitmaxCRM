"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const app_1 = require("./app");
const env_1 = require("./config/env");
const db_1 = require("./config/db");
const socket_1 = require("./config/socket");
const email_notification_worker_1 = require("./modules/notifications/email-notification.worker");
async function bootstrap() {
    await (0, db_1.connectDB)();
    (0, email_notification_worker_1.startEmailNotificationWorker)();
    const app = (0, app_1.createApp)();
    const httpServer = http_1.default.createServer(app);
    (0, socket_1.createSocketServer)(httpServer);
    httpServer.listen(env_1.env.port, () => {
        console.log(`Server listening on port ${env_1.env.port} (${env_1.env.nodeEnv})`);
    });
    const shutdown = async (signal) => {
        console.log(`${signal} received, shutting down...`);
        httpServer.close(async () => {
            await (0, db_1.disconnectDB)();
            process.exit(0);
        });
    };
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
    process.on('SIGINT', () => void shutdown('SIGINT'));
}
bootstrap().catch((error) => {
    console.error('Failed to bootstrap server:', error);
    process.exit(1);
});
//# sourceMappingURL=server.js.map