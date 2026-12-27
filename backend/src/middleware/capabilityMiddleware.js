import SellerProfile from "../models/SellerProfile.js";
import TransporterProfile from "../models/TransporterProfile.js";
import User from "../models/User.js";

function approved(Model, key, label) {
  return async (req, res, next) => {
    const profile = await Model.findOne({ userId: req.user._id, status: "approved" });
    if (!profile) {
      return res.status(403).json({ success: false, message: "Approved " + label + " account required" });
    }
    req[key] = profile;
    next();
  };
}

export const requireApprovedSeller = approved(SellerProfile, "sellerProfile", "seller");
export const requireApprovedTransporter = approved(TransporterProfile, "transporterProfile", "transporter");

export async function requireAdmin(req, res, next) {
  const user = await User.findById(req.user._id).select("+isAdmin");
  if (!user?.isActive || !user.isAdmin) {
    return res.status(403).json({ success: false, message: "Admin access required" });
  }
  next();
}
