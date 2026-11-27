import { Document, Schema, model } from 'mongoose';

export type OtpPurpose = 'signup' | 'login';

export interface IOtp extends Document {
  email: string;
  purpose: OtpPurpose;
  otpHash: string;
  name?: string;
  expiresAt: Date;
  attempts: number;
  used: boolean;
  createdAt: Date;
}

const otpSchema = new Schema<IOtp>(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: ['signup', 'login'],
      required: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      trim: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // MongoDB TTL auto-delete
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    used: {
      type: Boolean,
      default: false,
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  },
);

// Compound index for fast queries when verifying
otpSchema.index({ email: 1, purpose: 1, used: 1, createdAt: -1 });

export const Otp = model<IOtp>('Otp', otpSchema);
