import { useState } from "react";
import { commodityPhoto } from "../services/commodityImages";

// Seller photo when it loads; otherwise a labelled representative photo of the commodity.
export default function LotPhoto({ commodity, image, seller }) {
  const [failed, setFailed] = useState(false);
  const own = image && !failed;
  const photo = commodityPhoto(commodity);
  return <div className="listing-photo">
    <img src={own ? image : photo.src} srcSet={own ? undefined : photo.srcSet} sizes="(max-width: 600px) 100vw, 380px" alt={own ? `${commodity} lot listed by ${seller}` : photo.alt}
      width="960" height="640" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    {!own && <span className="photo-note">Representative photo</span>}
  </div>;
}
