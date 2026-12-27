import { useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, MapPin } from "lucide-react";
import { api, explain } from "../services/api";
import { kg, rupees } from "../services/units";
import { toKg, validateListing } from "../services/listingRules";
import { commodityPhotos } from "../services/commodityImages";
import { PageHeader } from "./AppLayout";
import ImageLinkField from "./ImageLinkField";
import LotPhoto from "./LotPhoto";

const units = Object.keys(kg);
const blank = {
  commodity: "", variety: "", grade: "", quantity: "", quantityUnit: "quintal", minQty: "", minUnit: "quintal",
  price: "", priceUnit: "quintal", destination: "", freight: "", deliveryDays: "", image: ""
};
const kgText = (amount, unit) => {
  const total = toKg(amount, unit);
  return total ? `= ${total.toLocaleString("en-IN")} kg` : "";
};

function Field({ label, name, error, hint, children }) {
  return <div className="field">
    <label htmlFor={"add-" + name}>{label}</label>
    {children}
    {error ? <span className="field-error" id={`add-${name}-error`}>{error}</span>
      : hint && <span className="field-hint">{hint}</span>}
  </div>;
}

export default function AddProduct({ seller, onDone }) {
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");
  const [published, setPublished] = useState(null);
  const formRef = useRef(null);

  function set(name, value) {
    const next = { ...values, [name]: value };
    setValues(next);
    if (tried) setErrors(validateListing(next).errors);
  }
  // Shared props for text and number inputs.
  const input = (name, extra = {}) => ({
    id: "add-" + name, name, value: values[name], onChange: e => set(name, e.target.value),
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `add-${name}-error` : undefined, ...extra
  });
  const unitSelect = (name, label) => <select aria-label={label} value={values[name]} onChange={e => set(name, e.target.value)}>
    {units.map(u => <option key={u}>{u}</option>)}
  </select>;

  async function submit(event) {
    event.preventDefault();
    setTried(true);
    setServerError("");
    const { errors: found, body } = validateListing(values);
    setErrors(found);
    if (!body) {
      // First invalid field in page order (the new aria-invalid isn't rendered yet).
      formRef.current?.querySelector(Object.keys(found).map(name => `[name="${name}"]`).join(","))?.focus();
      return;
    }
    setBusy(true);
    try {
      const { product } = await api("products", body);
      setPublished(product);
    } catch (err) {
      setServerError(err.status === 403 ? "Your seller account is not approved for publishing listings."
        : err.detail || explain(err));
    } finally {
      setBusy(false);
    }
  }

  if (published) return <>
    <PageHeader eyebrow="SELLER" title="Listing published" />
    <section className="panel-card publish-done" role="status">
      <CheckCircle2 size={28} />
      <div>
        <h2>{published.commodity} · {published.variety} · {published.grade}</h2>
        <p className="muted">{published.availableKg.toLocaleString("en-IN")} kg at {rupees(published.price)}/{published.unit},
          minimum order {published.minKg.toLocaleString("en-IN")} kg. Buyers can now find it in the marketplace.</p>
        <div className="page-action">
          <button className="btn btn-primary" onClick={() => onDone("Inventory")}>View your products</button>
          <button className="btn btn-secondary" onClick={() => { setPublished(null); setValues(blank); setTried(false); setErrors({}); }}>Add another product</button>
        </div>
      </div>
    </section>
  </>;

  const errorCount = Object.keys(errors).length;
  const availableKg = toKg(values.quantity, values.quantityUnit);
  const minKg = toKg(values.minQty, values.minUnit);

  return <>
    <PageHeader eyebrow="SELLER" title="Add product"
      description="Publish a wholesale lot. Buyers see it in the marketplace as soon as it’s saved."
      action={<button className="btn btn-ghost" onClick={() => onDone("Seller Dashboard")}><ArrowLeft size={16} /> Seller dashboard</button>} />

    <form ref={formRef} className="add-product" onSubmit={submit} noValidate>
      <div className="add-product-main">
        {tried && errorCount > 0 && <p className="error" role="alert">Check {errorCount} {errorCount === 1 ? "field" : "fields"} below.</p>}
        {serverError && <p className="error" role="alert">{serverError}</p>}

        <fieldset className="panel-card form-section" disabled={busy}>
          <legend>Product</legend>
          <div className="form-grid three">
            <Field label="Commodity" name="commodity" error={errors.commodity}>
              <input {...input("commodity", { list: "commodity-options", autoComplete: "off", placeholder: "e.g. Potato" })} />
              <datalist id="commodity-options">{Object.values(commodityPhotos).filter(p => p.label !== "Vegetables").map(p => <option key={p.label} value={p.label} />)}</datalist>
            </Field>
            <Field label="Variety" name="variety" error={errors.variety}>
              <input {...input("variety", { placeholder: "e.g. Jyoti" })} />
            </Field>
            <Field label="Grade" name="grade" error={errors.grade} hint="As agreed with buyers, e.g. A, FAQ, 55 mm+">
              <input {...input("grade", { placeholder: "e.g. A" })} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="panel-card form-section" disabled={busy}>
          <legend>Quantity and price</legend>
          <div className="form-grid three">
            <Field label="Quantity available" name="quantity" error={errors.quantity} hint={kgText(values.quantity, values.quantityUnit)}>
              <span className="input-group">
                <input {...input("quantity", { type: "number", min: 0, step: "any", inputMode: "decimal" })} />
                {unitSelect("quantityUnit", "Quantity unit")}
              </span>
            </Field>
            <Field label="Minimum order quantity" name="minQty" error={errors.minQty} hint={kgText(values.minQty, values.minUnit)}>
              <span className="input-group">
                <input {...input("minQty", { type: "number", min: 0, step: "any", inputMode: "decimal" })} />
                {unitSelect("minUnit", "Minimum order unit")}
              </span>
            </Field>
            <Field label="Asking price (₹)" name="price" error={errors.price}>
              <span className="input-group">
                <input {...input("price", { type: "number", min: 0, step: "0.01", inputMode: "decimal" })} />
                {unitSelect("priceUnit", "Price per")}
              </span>
            </Field>
          </div>
        </fieldset>

        <fieldset className="panel-card form-section" disabled={busy}>
          <legend>Location and delivery</legend>
          <div className="form-grid">
            <div className="field">
              <span className="field-label">Mandi location</span>
              <p className="readonly-value"><MapPin size={15} /> {seller?.mandiLocation || "Not set"}</p>
              <span className="field-hint">Taken from your approved seller profile. It can’t be changed per listing yet.</span>
            </div>
            <Field label="Delivery city or district" name="destination" error={errors.destination} hint="The city your freight estimate is for">
              <input {...input("destination", { placeholder: "e.g. Patna" })} />
            </Field>
            <Field label="Freight estimate (₹ per order)" name="freight" error={errors.freight} hint="Enter 0 if the buyer arranges transport">
              <input {...input("freight", { type: "number", min: 0, step: "0.01", inputMode: "decimal" })} />
            </Field>
            <Field label="Delivery time (days)" name="deliveryDays" error={errors.deliveryDays}>
              <input {...input("deliveryDays", { type: "number", min: 1, max: 365, step: 1, inputMode: "numeric" })} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="panel-card form-section" disabled={busy}>
          <legend>Photo</legend>
          <ImageLinkField commodity={values.commodity} value={values.image} onChange={value => set("image", value)} error={errors.image} />
        </fieldset>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Publishing…" : "Publish listing"}</button>
          <button type="button" className="btn btn-ghost" onClick={() => onDone("Seller Dashboard")}>Cancel</button>
        </div>
      </div>

      <aside className="add-product-preview" aria-label="Listing preview">
        <span className="eyebrow">BUYER PREVIEW · NOT PUBLISHED</span>
        <article className="listing-card">
          <LotPhoto key={values.image} commodity={values.commodity} image={/^https:\/\//.test(values.image) ? values.image : ""} seller={seller?.businessName} />
          <div className="listing-top">
            <div><h3>{values.commodity || "Commodity"}</h3>
              <span className="listing-sub">{[values.variety, values.grade && "Grade " + values.grade].filter(Boolean).join(" · ") || "Variety · grade"}</span></div>
            <div className="listing-price"><strong>{Number(values.price) > 0 ? rupees(Number(values.price)) : "₹ —"}</strong><span>per {values.priceUnit}</span></div>
          </div>
          <p className="listing-seller"><MapPin size={14} /> {seller?.mandiLocation || "Mandi"} · {seller?.businessName || "Your business"}</p>
          <dl className="listing-facts">
            <div><dt>Available</dt><dd>{availableKg ? availableKg.toLocaleString("en-IN") + " kg" : "—"}</dd></div>
            <div><dt>Minimum order</dt><dd>{minKg ? minKg.toLocaleString("en-IN") + " kg" : "—"}</dd></div>
          </dl>
        </article>
      </aside>
    </form>
  </>;
}
