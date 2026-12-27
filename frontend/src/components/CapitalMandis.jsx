import { useState } from "react";

// Suggested searches only. Availability comes from the products API.
const markets = [
  ["Andhra Pradesh", "Amaravati", "Green chilli", "Tomato", "Okra"],
  ["Arunachal Pradesh", "Itanagar", "Cabbage", "Ginger", "Pumpkin"],
  ["Assam", "Dispur", "Bottle gourd", "Potato", "Brinjal"],
  ["Bihar", "Patna", "Cauliflower", "Potato", "Onion"],
  ["Chhattisgarh", "Raipur", "Tomato", "Okra", "Bitter gourd"],
  ["Goa", "Panaji", "Cucumber", "Pumpkin", "Beans"],
  ["Gujarat", "Gandhinagar", "Onion", "Potato", "Cluster beans"],
  ["Haryana", "Chandigarh", "Carrot", "Radish", "Cauliflower"],
  ["Himachal Pradesh", "Shimla", "Peas", "Capsicum", "Tomato"],
  ["Jharkhand", "Ranchi", "Cabbage", "Beans", "Tomato"],
  ["Karnataka", "Bengaluru", "Beans", "Carrot", "Capsicum"],
  ["Kerala", "Thiruvananthapuram", "Drumstick", "Yam", "Ash gourd"],
  ["Madhya Pradesh", "Bhopal", "Garlic", "Onion", "Potato"],
  ["Maharashtra", "Mumbai", "Onion", "Tomato", "Okra"],
  ["Manipur", "Imphal", "Pumpkin", "Cabbage", "Peas"],
  ["Meghalaya", "Shillong", "Potato", "Carrot", "Cauliflower"],
  ["Mizoram", "Aizawl", "Chayote", "Ginger", "Beans"],
  ["Nagaland", "Kohima", "Cabbage", "Green chilli", "Cucumber"],
  ["Odisha", "Bhubaneswar", "Brinjal", "Pointed gourd", "Okra"],
  ["Punjab", "Chandigarh", "Potato", "Peas", "Carrot"],
  ["Rajasthan", "Jaipur", "Cluster beans", "Onion", "Garlic"],
  ["Sikkim", "Gangtok", "Ginger", "Radish", "Chayote"],
  ["Tamil Nadu", "Chennai", "Drumstick", "Brinjal", "Tomato"],
  ["Telangana", "Hyderabad", "Green chilli", "Tomato", "Onion"],
  ["Tripura", "Agartala", "Pumpkin", "Brinjal", "Cucumber"],
  ["Uttar Pradesh", "Lucknow", "Potato", "Peas", "Bottle gourd"],
  ["Uttarakhand", "Dehradun", "Radish", "Peas", "Cauliflower"],
  ["West Bengal", "Kolkata", "Potato", "Pointed gourd", "Brinjal"]
];

export default function CapitalMandis({ onSearch }) {
  const [state, setState] = useState("");
  const [, city, ...vegetables] = markets.find(row => row[0] === state) || [];
  return <section className="capital-mandis">
    <label>Browse mandis by state capital
      <select value={state} onChange={event => setState(event.target.value)}>
        <option value="">Choose a state</option>
        {markets.map(([name, capital]) =>
          <option key={name} value={name}>{name} — {capital}</option>)}
      </select>
    </label>
    {city && <div>
      <p>Search seller listings in {city}</p>
      <div className="empty-actions">
        {vegetables.map(vegetable => <button type="button" className="btn btn-secondary"
          key={vegetable} onClick={() => onSearch(city, vegetable)}>{vegetable}</button>)}
        <button type="button" className="btn btn-ghost" onClick={() => onSearch(city, "")}>All produce</button>
      </div>
    </div>}
  </section>;
}
