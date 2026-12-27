import mongoose from "mongoose";

const transporterProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },

    vehicleNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },

    serviceArea: {
      type: String,
      required: true,
      trim: true
    },

    contactPhone: String,
    vehicleType: String,
    capacityKg: Number,
    chargePerKm: Number,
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
  "TransporterProfile",
  transporterProfileSchema
);
