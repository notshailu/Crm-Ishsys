import mongoose from 'mongoose';
import { normalizePhone } from '../utils/phone.js';

export const LEAD_STATUSES = [
  'New Lead',
  'Contacted',
  'Connected',
  'Interested',
  'Demo Scheduled',
  'Demo Completed',
  'Negotiation',
  'Payment Pending',
  'Won',
  'Lost',
];

const noteSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const historySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    details: { type: String, default: '' },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const leadSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    normalizedPhone: {
      type: String,
      index: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    city: {
      type: String,
      trim: true,
      default: '',
    },
    businessType: {
      type: String,
      trim: true,
      default: '',
    },
    leadSource: {
      type: String,
      trim: true,
      default: 'Manual',
      index: true,
    },
    campaignName: { type: String, trim: true, default: '', index: true },
    adSetName: { type: String, trim: true, default: '' },
    adName: { type: String, trim: true, default: '' },
    metaLeadId: { type: String, trim: true, sparse: true, unique: true },
    metaCampaignId: { type: String, trim: true, default: '' },
    metaAdSetId: { type: String, trim: true, default: '' },
    metaAdId: { type: String, trim: true, default: '' },
    metaFormId: { type: String, trim: true, default: '' },
    referralData: { type: mongoose.Schema.Types.Mixed, default: null },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: LEAD_STATUSES,
      default: 'New Lead',
      index: true,
    },
    nextFollowUp: {
      type: Date,
      default: null,
      index: true,
    },
    dealValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    notesSummary: {
      type: String,
      trim: true,
      default: '',
    },
    notes: [noteSchema],
    history: [historySchema],
    consentGiven: {
      type: Boolean,
      default: true,
    },
    capiEventsSent: {
      qualified: { type: Date, default: null },
      demoCompleted: { type: Date, default: null },
      purchase: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

leadSchema.pre('save', function syncNormalizedPhone() {
  if (this.isModified('phone') || !this.normalizedPhone) {
    this.normalizedPhone = normalizePhone(this.phone);
  }
});

leadSchema.index({ createdAt: -1 });
leadSchema.index({ name: 'text', email: 'text', phone: 'text', city: 'text', campaignName: 'text' });

const Lead = mongoose.model('Lead', leadSchema);
export default Lead;
