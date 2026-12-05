import mongoose from 'mongoose';

const payrollRecordSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    month: {
      type: String,
      required: true,
      index: true,
    },
    baseSalary: { type: Number, required: true, min: 0 },
    incentives: { type: Number, default: 0, min: 0 },
    salaryAdvance: { type: Number, default: 0, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    netPayable: { type: Number, required: true, min: 0 },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Paid'],
      default: 'Pending',
      index: true,
    },
    paidAt: { type: Date, default: null },
    paymentMethod: { type: String, default: 'Bank Transfer' },
    referenceId: { type: String, default: '' },
    notes: { type: String, default: '' },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

payrollRecordSchema.index({ employee: 1, month: 1 }, { unique: true });

payrollRecordSchema.pre('validate', function computeNet() {
  const base = Math.max(0, Number(this.baseSalary) || 0);
  const inc = Math.max(0, Number(this.incentives) || 0);
  const adv = Math.max(0, Number(this.salaryAdvance) || 0);
  const ded = Math.max(0, Number(this.deductions) || 0);
  this.netPayable = Math.max(0, base + inc - adv - ded);
});

const PayrollRecord = mongoose.model('PayrollRecord', payrollRecordSchema);
export default PayrollRecord;
