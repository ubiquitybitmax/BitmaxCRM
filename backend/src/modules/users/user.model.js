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
exports.User = exports.AgentStatus = exports.UserRole = void 0;
const mongoose_1 = __importStar(require("mongoose"));
exports.UserRole = {
    SUPER_ADMIN: 'super_admin',
    TENANT_ADMIN: 'tenant_admin',
    SUPERVISOR: 'supervisor',
    AGENT: 'agent',
    CUSTOMER: 'customer',
};
exports.AgentStatus = {
    AVAILABLE: 'available',
    BUSY: 'busy',
    OFFLINE: 'offline',
};
const userSchema = new mongoose_1.Schema({
    name: {
        type: String,
        required: [true, 'Name is required'],
        trim: true,
    },
    email: {
        type: String,
        required: [true, 'Email is required'],
        lowercase: true,
        trim: true,
        match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    password: {
        type: String,
        required: [true, 'Password is required'],
        minlength: [6, 'Password must be at least 6 characters long'],
        select: false,
    },
    passwordResetTokenHash: {
        type: String,
        default: null,
        select: false,
    },
    passwordResetExpiresAt: {
        type: Date,
        default: null,
        select: false,
    },
    role: {
        type: String,
        enum: {
            values: Object.values(exports.UserRole),
            message: '{VALUE} is not a valid role',
        },
        required: [true, 'Role is required'],
        default: exports.UserRole.CUSTOMER,
    },
    tenantId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Tenant',
        default: null,
    },
    status: {
        type: String,
        enum: {
            values: Object.values(exports.AgentStatus),
            message: '{VALUE} is not a valid status',
        },
    },
    isActive: {
        type: Boolean,
        default: true,
    },
}, {
    timestamps: true,
});
// Compound unique index:
// - super_admin (tenantId: null) is globally unique by email
// - tenant users & customers are unique per tenant, allowing same email across companies
userSchema.index({ email: 1, tenantId: 1 }, { unique: true });
userSchema.pre('validate', function () {
    if (this.role === exports.UserRole.SUPER_ADMIN) {
        this.tenantId = null;
        this.status = undefined;
        return;
    }
    if (!this.tenantId) {
        this.invalidate('tenantId', 'Tenant ID is required for non-super_admin roles');
    }
    if (this.role === exports.UserRole.SUPERVISOR ||
        this.role === exports.UserRole.AGENT) {
        if (!this.status) {
            this.status = exports.AgentStatus.OFFLINE;
        }
    }
    else {
        this.status = undefined;
    }
});
const sanitizeTransform = (_doc, ret) => {
    if (ret._id) {
        ret.id = String(ret._id);
    }
    delete ret.password;
    delete ret.passwordResetTokenHash;
    delete ret.passwordResetExpiresAt;
    delete ret.__v;
    return ret;
};
userSchema.set('toJSON', { transform: sanitizeTransform });
userSchema.set('toObject', { transform: sanitizeTransform });
exports.User = mongoose_1.default.models.User || mongoose_1.default.model('User', userSchema);
//# sourceMappingURL=user.model.js.map