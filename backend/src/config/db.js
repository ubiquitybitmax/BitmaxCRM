"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectDB = connectDB;
exports.disconnectDB = disconnectDB;
const mongoose_1 = __importDefault(require("mongoose"));
const dns_1 = require("node:dns");
const env_1 = require("./env");
async function connectDB() {
    if (env_1.env.dnsServers.length > 0) {
        dns_1.setServers(env_1.env.dnsServers);
    }
    await mongoose_1.default.connect(env_1.env.mongodbUri);
    console.log('MongoDB connected');
}
async function disconnectDB() {
    await mongoose_1.default.disconnect();
    console.log('MongoDB disconnected');
}
//# sourceMappingURL=db.js.map