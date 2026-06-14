import mongoose, { Schema, Document as MongoDocument } from 'mongoose';
import { CREDIT_PACKAGES, CreditPackageId } from '../config/packages.config';

export type PaymentOrderStatus = 'pending' | 'paid' | 'cancelled' | 'expired';

// Đơn pending quá thời gian này coi như hết hạn (lazy expiry khi poll/sync).
export const ORDER_PENDING_TTL_MS = 15 * 60 * 1000;

export interface IPaymentOrder extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  orderCode: number; // orderId gửi sang VietQR (dạng số, unique)
  packageId: CreditPackageId;
  amount: number; // VND — snapshot từ config lúc tạo đơn
  credits: number; // snapshot từ config lúc tạo đơn
  status: PaymentOrderStatus;
  paidAt?: Date;
  gatewayTransactionId?: string; // mã giao dịch từ callback/đối soát, để đối soát tay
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
    paidAt: { type: Date },
    gatewayTransactionId: { type: String },
  },
  { timestamps: true }
);

export const PaymentOrder = mongoose.model<IPaymentOrder>('PaymentOrder', paymentOrderSchema);
