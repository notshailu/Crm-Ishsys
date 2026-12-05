import mongoose from 'mongoose';

const otherItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const monthlySheetSchema = new mongoose.Schema(
  {
    month: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    revenue: { type: Number, default: 0, min: 0 },
    adsExpense: { type: Number, default: 0, min: 0 },
    internSalaries: { type: Number, default: 0, min: 0 },
    incentives: { type: Number, default: 0, min: 0 },
    softwareHosting: { type: Number, default: 0, min: 0 },
    operational: { type: Number, default: 0, min: 0 },
    otherItems: [otherItemSchema],
    totalExpenses: { type: Number, default: 0, min: 0 },
    netProfit: { type: Number, default: 0 },
    profitMarginPct: { type: Number, default: 0 },
    notes: { type: String, trim: true, default: '' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

monthlySheetSchema.pre('save', function computeTotals() {
  const otherSum = (this.otherItems || []).reduce(
    (s, i) => s + Math.max(0, Number(i.amount) || 0),
    0
  );
  this.totalExpenses = Number(
    (
      (Number(this.adsExpense) || 0) +
      (Number(this.internSalaries) || 0) +
      (Number(this.incentives) || 0) +
      (Number(this.softwareHosting) || 0) +
      (Number(this.operational) || 0) +
      otherSum
    ).toFixed(2)
  );
  this.netProfit = Number(((Number(this.revenue) || 0) - this.totalExpenses).toFixed(2));
  this.profitMarginPct =
    this.revenue > 0 ? Number(((this.netProfit / this.revenue) * 100).toFixed(1)) : 0;
});

const MonthlySheet = mongoose.model('MonthlySheet', monthlySheetSchema);
export default MonthlySheet;
