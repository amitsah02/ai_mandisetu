import { useState } from "react";
import LotPhoto from "./LotPhoto";
import { httpsLink } from "../services/listingRules";

// Photo link with a live preview. The API stores an HTTPS link only; file upload is not
// available yet (see IMAGE_UPLOAD_API.md). Works uncontrolled (inside <Form>) or controlled.
export default function ImageLinkField({ initial = "", commodity, value, onChange, error }) {
  const [own, setOwn] = useState(initial);
  const [broken, setBroken] = useState(false);
  const link = value ?? own;
  const preview = link || initial;
  const valid = httpsLink(preview);
  const change = event => {
    const next = event.target.value.trim();
    if (onChange) onChange(next);
    else setOwn(next);
    setBroken(false);
  };
  return <div className="image-field">
    <div className="field">
      <label>Product photo link (HTTPS, optional)
        <input name="image" type="url" value={link} maxLength={1200} placeholder="https://…" onChange={change}
          aria-invalid={error ? true : undefined} aria-describedby={error ? "image-error" : undefined} />
      </label>
      {error && <span className="field-error" id="image-error">{error}</span>}
    </div>
    <div className="image-preview">
      {valid && !broken
        ? <img src={preview} alt="Preview of the product photo" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        : <LotPhoto commodity={commodity} />}
      <p className="muted">{!link && initial ? "Leaving this blank keeps your saved photo. Paste a new HTTPS link to replace it."
        : broken ? "This link didn’t load as an image. Check that it is public and points to an image file."
        : valid ? "Preview of your photo as buyers will see it."
        : "Without a link, buyers see a representative commodity photo labelled as such. Uploading files directly isn’t supported yet."}</p>
    </div>
  </div>;
}
