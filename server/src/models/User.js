import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { toJSONOptions } from '../utils/toJSON.js';

export const ROLES = ['viewer', 'responder', 'admin'];

// Cost factor: each +1 doubles the hashing time. 10 is ~100ms in bcryptjs:
// slow enough to make brute-forcing stolen hashes expensive, fast enough for login.
export const SALT_ROUNDS = 10;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true, // creates a unique index; a duplicate insert fails with code 11000
      lowercase: true,
      trim: true,
    },
    // select: false means queries never return the hash unless asked for with .select('+password')
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'responder' },
  },
  { timestamps: true },
);

// Hash the password whenever it is set or changed, right before saving.
// Doing it here means no code path can ever store a plain-text password.
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
});

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

// Shape of a user in every JSON response: `id` instead of `_id`, no hash, no __v.
userSchema.set('toJSON', {
  transform(doc, ret) {
    toJSONOptions.transform(doc, ret);
    delete ret.password;
    return ret;
  },
});

export const User = mongoose.model('User', userSchema);
