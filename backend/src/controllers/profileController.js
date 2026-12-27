import User from "../models/User.js";
import SellerProfile from "../models/SellerProfile.js";
import TransporterProfile from "../models/TransporterProfile.js";

export function apply(Model) {
  return async (req, res) => {
    const profile = await Model.create({ ...req.body, userId: req.user._id, status: "pending" });
    res.status(201).json({ success: true, status: profile.status });
  };
}

export async function updateVehicle(req, res) {
  const vehicle = await TransporterProfile.findOneAndUpdate(
    { userId: req.user._id, status: "approved" }, { $set: req.body }, { returnDocument: "after" }
  );
  res.json({ success: true, vehicle });
}

export async function getMyCapabilities(req, res) {
  const userId = req.user._id;
  const [user, seller, transporter] = await Promise.all([
    User.findById(userId).select("+isAdmin +password"),
    SellerProfile.findOne({ userId }),
    TransporterProfile.findOne({ userId })
  ]);

  res.json({
    success: true,
    seller, transporter,
    methods: User.loginMethods(user),
    capabilities: {
      admin: { enabled: user.isAdmin === true },
      buying: { enabled: true },
      selling: { status: seller?.status || "not_applied" },
      transport: { status: transporter?.status || "not_applied" }
    }
  });
}
