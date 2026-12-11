"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomerContact = void 0;
const mongoose_1 = require("mongoose");
const customerContactSchema = new mongoose_1.Schema({
    tenantId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Tenant',
        required: [true, 'Tenant ID is required'],
    },
    userId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'User ID is required'],
    },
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
    isActive: {
        type: Boolean,
        default: true,
    },
}, {
    timestamps: true,
});
// Compound unique index: email must be unique within a tenant
customerContactSchema.index({ tenantId: 1, email: 1 }, { unique: true });
// A user represents one customer contact within a tenant.
customerContactSchema.index({ tenantId: 1, userId: 1 }, { unique: true });
// Index for quick lookup by user
customerContactSchema.index({ userId: 1 });
// Index for tenant-wide customer listings
customerContactSchema.index({ tenantId: 1, isActive: 1 });
const sanitizeTransform = (_doc, ret) => {
    if (ret._id) {
        ret.id = String(ret._id);
    }
    delete ret.__v;
    return ret;
};
customerContactSchema.set('toJSON', { transform: sanitizeTransform });
customerContactSchema.set('toObject', { transform: sanitizeTransform });
exports.CustomerContact = mongoose_1.default.models.CustomerContact || mongoose_1.default.model('CustomerContact', customerContactSchema);
