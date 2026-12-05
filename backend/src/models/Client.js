import mongoose from 'mongoose';
import { normalizePhone } from '../utils/phone.js';

const clientSchema = new mongoose.Schema(
  {
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
      sparse: true,
      unique: true,
    },
    name: {
      type: String,
      required: [true, 'Client name is required'],
      trim: true,
    },
    companyName: {
      type: String,
      trim: true,
      default: '',
    },
    phone: {
      type: String,
      required: [true, 'Phone is required'],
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
    gstNumber: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    accountManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    totalBilled: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    outstanding: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

clientSchema.pre('save', function syncPhone() {
  if (this.isModified('phone') || !this.normalizedPhone) {
    this.normalizedPhone = normalizePhone(this.phone);
  }
  this.outstanding = Math.max(0, (this.totalBilled || 0) - (this.totalPaid || 0));
});

const Client = mongoose.model('Client', clientSchema);
export default Client;
