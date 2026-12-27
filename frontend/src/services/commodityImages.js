import potato from "../assets/commodities/potato.webp";
import onion from "../assets/commodities/onion.jpg";
import tomato from "../assets/commodities/tomato.webp";
import maize from "../assets/commodities/maize.webp";
import wheat from "../assets/commodities/wheat.jpg";
import rice from "../assets/commodities/rice.webp";
import pulses from "../assets/commodities/pulses.webp";
import cauliflower from "../assets/commodities/cauliflower.webp";
import cabbage from "../assets/commodities/cabbage.webp";
import vegetables from "../assets/commodities/vegetables.webp";

// 480px versions for small screens, keyed by file path.
const small = import.meta.glob("../assets/commodities/*-480.webp", { eager: true, import: "default" });

// The Wikimedia WebP photos have matching 480px and 960px versions.
// Each license requires attribution, shown on the Photo credits page.
export const commodityPhotos = {
  potato: { src: potato, label: "Potato", alt: "Potatoes packed in mesh sacks at a market in Kolkata",
    credit: ["Aloo in Plastic Sack - Kolkata", "Biswarup Ganguly", "CC BY 3.0", "https://creativecommons.org/licenses/by/3.0",
      "https://commons.wikimedia.org/wiki/File:Aloo_in_Plastic_Sack_-_Kolkata_2015-11-09_4707.JPG"] },
  onion: { src: onion, singleSource: true, label: "Onion", alt: "Onions",
    credit: ["Onion Mandi", "Balablitz", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0",
      "https://commons.wikimedia.org/wiki/File:Onion_Mandi.jpg"] },
  tomato: { src: tomato, label: "Tomato", alt: "A pile of ripe red tomatoes",
    credit: ["Bright ripe red tomatoes piled together", "PattayaPatrol", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0",
      "https://commons.wikimedia.org/wiki/File:DSCF0839_Bright_ripe_red_tomatoes_piled_together_their_glossy_skins_catching_the_light.jpg"] },
  maize: { src: maize, label: "Maize", alt: "Harvested maize cobs in a large tub",
    credit: ["QPM harvest3", "CIAT", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0",
      "https://commons.wikimedia.org/wiki/File:QPM_harvest3_(4426464923).jpg"] },
  wheat: { src: wheat, singleSource: true, label: "Wheat", alt: "Wheat",
    credit: ["Ripe wheat ears", "Jazzmaster1997", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0",
      "https://commons.wikimedia.org/wiki/File:Ripe_wheat_ears.jpg"] },
  rice: { src: rice, label: "Rice", alt: "Raw basmati rice grains in a bowl",
    credit: ["Basmati Rice India, raw", "cookbookman17", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0",
      "https://commons.wikimedia.org/wiki/File:Basmati_Rice_India,_raw.jpg"] },
  pulses: { src: pulses, label: "Pulses", alt: "Split red gram (tur dal) spread out in bulk",
    credit: ["Red gram, dal Cajanus cajan", "P Jeganathan", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0",
      "https://commons.wikimedia.org/wiki/File:Red_gram,_dal_Cajanus_cajan_JEG3360_.jpg"] },
  cauliflower: { src: cauliflower, label: "Cauliflower", alt: "Cauliflower heads stacked at Koyambedu market, Chennai",
    credit: ["India - Koyambedu Market - Cauliflower 01", "McKay Savage", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0",
      "https://commons.wikimedia.org/wiki/File:India_-_Koyambedu_Market_-_Cauliflower_01_(3986199101).jpg"] },
  cabbage: { src: cabbage, label: "Cabbage", alt: "Green cabbage heads piled for sale",
    credit: ["Brassica oleracea var. capitata zum Verkauf 2011", "4028mdk09", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0",
      "https://commons.wikimedia.org/wiki/File:Brassica_oleracea_var._capitata_zum_Verkauf_2011.JPG"] },
  vegetables: { src: vegetables, label: "Vegetables", alt: "Vegetable stalls with peppers, broccoli and cabbage at a Mumbai market",
    credit: ["Vegetable market in Mumbai", "Vardhanjp", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0",
      "https://commons.wikimedia.org/wiki/File:Vegetable_market_in_Mumbai.jpg"] }
};

// Common English and Hindi names. Order matters: "patta gobhi" (cabbage) before "gobhi".
const keywords = [
  ["potato", /\b(potato(es)?|aloo|alu)\b/], ["onion", /\b(onions?|pyaz|pyaaz|kanda)\b/], ["tomato", /\b(tomato(es)?|tamatar)\b/],
  ["maize", /\b(maize|corn|makka|makai)\b/], ["wheat", /\b(wheat|gehu|gehun|atta)\b/], ["rice", /\b(rice|paddy|chawal|basmati|dhan)\b/],
  ["pulses", /\b(pulses?|dal|daal|lentils?|gram|chana|tur|toor|arhar|moong|urad|masoor|rajma|peas?)\b/],
  ["cabbage", /\b(cabbages?|patta gobhi|band gobhi)\b/], ["cauliflower", /\b(cauliflowers?|gobhi|gobi)\b/]
];

for (const [key, photo] of Object.entries(commodityPhotos)) {
  if (photo.singleSource) continue;
  const thumbnail = small[`../assets/commodities/${key}-480.webp`];
  if (thumbnail) photo.srcSet = `${thumbnail} 480w, ${photo.src} 960w`;
}

// Representative photo for a commodity name; falls back to the general vegetables photo.
export function commodityPhoto(name = "") {
  const text = String(name).toLowerCase();
  const match = keywords.find(([, pattern]) => pattern.test(text));
  return commodityPhotos[match ? match[0] : "vegetables"];
}
