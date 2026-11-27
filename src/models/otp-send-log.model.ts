import { Document, Schema, model } from 'mongoose';

export interface IOtpSendLog extends Document {
  email: string;
  sentAt: Date;
  expiresAt: Date;
}

const otpSendLogSchema = new Schema<IOtpSendLog>(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    sentAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // TTL index auto-deletes records after 1 hour
    },
  },
  {
    timestamps: false,
  },
);

export const OtpSendLog = model<IOtpSendLog>('OtpSendLog', otpSendLogSchema);
