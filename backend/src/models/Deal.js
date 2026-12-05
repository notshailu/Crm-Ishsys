import mongoose from 'mongoose';

const dealSchema = new mongoose.Schema(
  {
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
      default: null,
      index: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
      index: true,
    },
    executive: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    packageName: {
      type: String,
      required: [true, 'Software package name is required'],
      trim: true,
    },
    dealAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    advancePayment: {
      type: Number,
      default: 0,
      min: 0,
    },
    remainingPayment: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Partial', 'Paid'],
      default: 'Pending',
      index: true,
    },
    commissionRate: {
      type: Number,
      default: 5,
      min: 0,
    },
    commissionAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    closedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    notes: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

dealSchema.pre('save', function computeFinancials() {
  const paid = Math.min(this.dealAmount, Math.max(0, this.advancePayment || 0));
  this.advancePayment = paid;
  this.remainingPayment = Math.max(0, this.dealAmount - paid);

  if (this.remainingPayment === 0 && this.dealAmount > 0) {
    this.paymentStatus = 'Paid';
  } else if (paid > 0) {
    this.paymentStatus = 'Partial';
  } else {
    this.paymentStatus = 'Pending';
  }

  this.commissionAmount = Math.round((this.dealAmount * (this.commissionRate || 0)) / 100);
});

const Deal = mongoose.model('Deal', dealSchema);
export default Deal;
