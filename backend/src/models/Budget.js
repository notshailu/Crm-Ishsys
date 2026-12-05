import mongoose from 'mongoose';

export const BUDGET_CATEGORIES = [
  'Total Business',
  'Meta Ads',
  'Salaries',
  'Software & Hosting',
  'Operational',
  'Marketing',
  'Office',
  'Other',
];

const budgetSchema = new mongoose.Schema(
  {
    month: {
      type: String,
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: BUDGET_CATEGORIES,
      required: true,
    },
    plannedAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    alertThresholdPct: {
      type: Number,
      default: 80,
      min: 1,
      max: 100,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

budgetSchema.index({ month: 1, category: 1 }, { unique: true });

const Budget = mongoose.model('Budget', budgetSchema);
export default Budget;
