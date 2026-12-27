import mongoose from "mongoose";

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  message: String, read: { type: Boolean, default: false }
}, { timestamps: true });
export const Notification = mongoose.model("Notification", schema);

export function notify(session, users, message) {
  return Notification.insertMany(users.map(userId => ({ userId, message })), { session });
}
