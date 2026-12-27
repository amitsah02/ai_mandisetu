import mongoose from "mongoose";

const sellerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },

    businessName: {
      type: String,
      required: true,
      trim: true
    },

    mandiLocation: {
      type: String,
      required: true,
      trim: true
    },

    businessAddress: String,
    verification: String,
    contactPhone: String,
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "suspended"],
      default: "pending"
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },

    reviewedAt: Date
  },
  { timestamps: true }
);

export default mongoose.model(
  "SellerProfile",
  sellerProfileSchema
);
