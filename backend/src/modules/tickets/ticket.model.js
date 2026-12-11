"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Ticket = void 0;
const mongoose_1 = require("mongoose");
const ticketSchema = new mongoose_1.Schema({
    tenantId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Tenant',
        required: [true, 'Tenant ID is required'],
    },
    customerId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'Customer ID is required'],
    },
    customerContactId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'CustomerContact',
        required: [true, 'Customer Contact ID is required'],
    },
    ticketNumber: {
        type: String,
        required: [true, 'Ticket number is required'],
    },
    subject: {
        type: String,
        required: [true, 'Subject is required'],
        trim: true,
    },
    description: {
        type: String,
        required: [true, 'Description is required'],
        trim: true,
    },
    status: {
        type: String,
        enum: {
            values: ['new', 'open', 'pending', 'resolved', 'closed'],
            message: '{VALUE} is not a valid status',
        },
        default: 'new',
    },
    priority: {
        type: String,
        enum: {
            values: ['low', 'medium', 'high', 'urgent'],
            message: '{VALUE} is not a valid priority',
        },
        default: 'medium',
    },
    assignedAgentId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
    },
    assignedTeamId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Team',
        default: null,
    },
    conversationId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Conversation',
        default: null,
    },
    source: {
        type: String,
        enum: {
            values: ['customer_portal'],
            message: '{VALUE} is not a valid source',
        },
        default: 'customer_portal',
    },
    resolvedAt: {
        type: Date,
        default: null,
    },
    closedAt: {
        type: Date,
        default: null,
    },
}, {
    timestamps: true,
});
// Compound unique index: ticketNumber must be unique within a tenant
ticketSchema.index({ tenantId: 1, ticketNumber: 1 }, { unique: true });
// Index for customer's tickets
ticketSchema.index({ tenantId: 1, customerId: 1 });
// Index for agent's assigned tickets
ticketSchema.index({ tenantId: 1, assignedAgentId: 1 });
// Index for team's tickets
ticketSchema.index({ tenantId: 1, assignedTeamId: 1 });
// Index for status filtering
ticketSchema.index({ tenantId: 1, status: 1 });
// Index for creation date sorting
ticketSchema.index({ createdAt: -1 });
const sanitizeTransform = (_doc, ret) => {
    if (ret._id) {
        ret.id = String(ret._id);
    }
    delete ret.__v;
    return ret;
};
ticketSchema.set('toJSON', { transform: sanitizeTransform });
ticketSchema.set('toObject', { transform: sanitizeTransform });
exports.Ticket = mongoose_1.default.models.Ticket || mongoose_1.default.model('Ticket', ticketSchema);
