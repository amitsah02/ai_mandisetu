import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    phone: {
      type: String,
      trim: true
    },

    password: {
      type: String,
      required: function () {
        return this.authProvider === "local";
      },
      select: false
    },

    firebaseUid: {
      type: String,
      unique: true,
      sparse: true
    },

    delivery: { phone: String, address: String, destination: String },
    sessionVersion: { type: Number, default: 0 },
    resetDigest: { type: String, select: false },
    resetExpires: { type: Date, select: false },

    // Signup origin only. Login methods are derived from the actual credentials.
    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local"
    },

    isVerified: {
      type: Boolean,
      default: false
    },

    isActive: {
      type: Boolean,
      default: true
    },

    isAdmin: {
      type: Boolean,
      default: false,
      select: false
    }
  },
  { timestamps: true }
);

userSchema.statics.loginMethods = function (user) {
  return { password: Boolean(user.password), google: Boolean(user.firebaseUid) };
};

const User = mongoose.model("User", userSchema);

export default User;
