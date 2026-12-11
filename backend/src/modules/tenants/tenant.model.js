"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.Tenant = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const DEFAULT_TENANT_FEATURES = {
    ticketManagement: true,
    agentAssignment: true,
    supervisorCreation: true,
    customerLiveChat: true,
    screenSharing: true,
    internalAgentChat: true,
    emailNotifications: true,
    reportsAnalytics: true,
    fileAttachments: true,
};
const tenantFeaturesSchema = new mongoose_1.Schema(Object.fromEntries(
    Object.entries(DEFAULT_TENANT_FEATURES).map(([feature]) => [
        feature,
        { type: Boolean, default: true },
    ]),
), { _id: false });
const tenantSchema = new mongoose_1.Schema({
    name: {
        type: String,
        required: [true, 'Tenant name is required'],
        trim: true,
    },
    slug: {
        type: String,
        required: [true, 'Tenant slug is required'],
        unique: true,
        lowercase: true,
        trim: true,
        match: [
            /^[a-z0-9-]+$/,
            'Slug can only contain lowercase letters, numbers, and hyphens',
        ],
    },
    domain: {
        type: String,
        unique: true,
        sparse: true,
        lowercase: true,
        trim: true,
    },
    isActive: {
        type: Boolean,
        default: true,
    },
    settings: {
        type: mongoose_1.Schema.Types.Mixed,
        default: {},
    },
    features: {
        type: tenantFeaturesSchema,
        default: () => ({}),
    },
}, {
    timestamps: true,
});
exports.Tenant = mongoose_1.default.models.Tenant || mongoose_1.default.model('Tenant', tenantSchema);
exports.DEFAULT_TENANT_FEATURES = DEFAULT_TENANT_FEATURES;
//# sourceMappingURL=tenant.model.js.map