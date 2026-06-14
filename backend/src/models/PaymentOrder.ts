import mongoose, { Schema, Document as MongoDocument } from 'mongoose';
import { CREDIT_PACKAGES, CreditPackageId } from '../config/packages.config';

export type PaymentOrderStatus = 'pending' | 'paid' | 'cancelled' | 'expired';

// Đơn pending quá thời gian này coi như hết hạn (lazy expiry khi poll/sync).
export const ORDER_PENDING_TTL_MS = 15 * 60 * 1000;

export interface IPaymentOrder extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  orderCode: number; // PayOS yêu cầu number, unique
  packageId: CreditPackageId;
  amount: number; // VND — snapshot từ config lúc tạo đơn
  credits: number; // snapshot từ config lúc tạo đơn
  status: PaymentOrderStatus;
  creditsAwarded: boolean; // true sau khi $inc credits cho user thành công (idempotent guard)
  paidAt?: Date;
  payosTransactionId?: string; // `reference` từ webhook, để đối soát
  createdAt: Date;
  updatedAt: Date;
}

const paymentOrderSchema = new Schema<IPaymentOrder>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orderCode: { type: Number, required: true, unique: true },
    packageId: {
      type: String,
      enum: Object.keys(CREDIT_PACKAGES),
      required: true,
    },
    amount: { type: Number, required: true },
    credits: { type: Number, required: true },
    status: {
      type: String,
      enum: ['pending', 'paid', 'cancelled', 'expired'],
      default: 'pending',
      index: true,
    },
    creditsAwarded: { type: Boolean, default: false },
    paidAt: { type: Date },
    payosTransactionId: { type: String },
  },
  { timestamps: true }
);

export const PaymentOrder = mongoose.model<IPaymentOrder>('PaymentOrder', paymentOrderSchema);
