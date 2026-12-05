import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 6,
      select: false,
    },
    role: {
      type: String,
      enum: ['super_admin', 'admin', 'executive', 'intern', 'finance_manager', 'developer'],
      default: 'executive',
      index: true,
    },
    employeeType: {
      type: String,
      enum: ['full_time', 'intern', 'contract'],
      default: 'full_time',
    },
    designation: {
      type: String,
      trim: true,
      default: '',
    },
    department: {
      type: String,
      trim: true,
      default: '',
    },
    baseSalary: {
      type: Number,
      default: 0,
      min: 0,
    },
    joiningDate: {
      type: Date,
      default: Date.now,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    commissionRate: {
      type: Number,
      default: 5,
      min: 0,
      max: 100,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = async function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  const normalizedRole = this.role === 'admin' ? 'super_admin' : this.role;
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: normalizedRole,
    employeeType: this.employeeType || 'full_time',
    designation: this.designation || '',
    department: this.department || '',
    baseSalary: this.baseSalary || 0,
    joiningDate: this.joiningDate,
    phone: this.phone,
    commissionRate: this.commissionRate,
    isActive: this.isActive,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

const User = mongoose.model('User', userSchema);
export default User;
