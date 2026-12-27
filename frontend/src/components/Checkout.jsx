import { useState } from "react";
import { Form } from "./MarketUI";
import { rupees } from "../services/units";

export default function Checkout({ delivery, destination, total, submit }) {
  const [placed, setPlaced] = useState(false);
  if (placed) return <p role="status" className="notice">Stock reserved. See My Orders for seller confirmation.</p>;
  return <>
    <p>Estimated landed cost in {destination} · <strong>{rupees(total)}</strong></p>
    <p>Unconfirmed reservations expire after 24 hours.</p>
    <Form initial={delivery || {}} fields={{ phone: ["Delivery phone", "tel"], address: "Full delivery address",
      save: ["Save these details for future orders", "checkbox", true] }}
      label="Confirm order" submit={async data => {
        await submit({ ...data, destination });
        setPlaced(true);
      }} />
  </>;
}
