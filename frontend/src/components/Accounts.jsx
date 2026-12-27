import { api } from "../services/api";
import { Form } from "./MarketUI";

const seller = { businessName: "Business name", mandiLocation: "Mandi location",
  businessAddress: "Business address", verification: "Trade licence or verification reference" };
const vehicle = { vehicleNumber: "Vehicle registration", vehicleType: "Vehicle type",
  capacityKg: ["Capacity (kg)", "number"], serviceArea: "Service area",
  chargePerKm: ["Rate (₹/km)", "number"] };

export function Applications({ profile, refresh, only }) {
  return <div className="grid">{["seller", "transporter"].filter(type => !only || type === only).map(type => {
    const record = profile[type];
    const edit = type === "transporter" && record?.status === "approved";
    return <article key={type}>
      <h2>{record ? type === "seller" ? "Seller application" : "Vehicle details" : "Become a " + type}</h2>
      {record && <p>{record.businessName || record.vehicleNumber} · {record.status}</p>}
      {(!record || edit) && <Form fields={{ ...(type === "seller" ? seller : vehicle), contactPhone: ["Contact number", "tel"] }}
        initial={record || {}} label={edit ? "Save vehicle" : "Apply as " + type}
        submit={async data => {
          await api(edit ? "profiles/vehicle" : "profiles/" + type + "/apply", data, undefined, edit ? "PATCH" : "POST");
          refresh();
        }} />}
    </article>;
  })}</div>;
}
