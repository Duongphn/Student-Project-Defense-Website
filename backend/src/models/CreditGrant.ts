import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

// Lịch sử admin cấp/trừ credit thủ công — mỗi bản ghi là một lần điều chỉnh.
// Số dư thật vẫn nằm ở User.credits; balanceAfter chỉ là snapshot để đối soát.
export interface ICreditGrant extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  adminId: mongoose.Types.ObjectId;
  amount: number; // dương = cấp thêm, âm = thu hồi
  note: string;
  balanceAfter: number;
  createdAt: Date;
  updatedAt: Date;
}

const creditGrantSchema = new Schema<ICreditGrant>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    adminId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true },
    note: { type: String, default: '', trim: true, maxlength: 200 },
    balanceAfter: { type: Number, required: true },
  },
  { timestamps: true }
);

export const CreditGrant = mongoose.model<ICreditGrant>('CreditGrant', creditGrantSchema);
