import { useEffect, useState } from "react";

export default function CoordinatePicker({ center, onSelect }) {
  const [latitude, setLatitude] = useState(""),
    [longitude, setLongitude] = useState("");
  useEffect(() => {
    setLatitude(center ? String(center[0]) : "");
    setLongitude(center ? String(center[1]) : "");
  }, [center?.[0], center?.[1]]);
  function submit(event) {
    event.preventDefault();
    onSelect([Number(latitude), Number(longitude)]);
  }
  return (
    <form className="coordinate-picker" onSubmit={submit}>
      <span>Ou saisir une position :</span>
      <label>
        Latitude
        <input
          type="number"
          step="any"
          min="-90"
          max="90"
          required
          value={latitude}
          onChange={(e) => setLatitude(e.target.value)}
        />
      </label>
      <label>
        Longitude
        <input
          type="number"
          step="any"
          min="-180"
          max="180"
          required
          value={longitude}
          onChange={(e) => setLongitude(e.target.value)}
        />
      </label>
      <button className="button button-outline" type="submit">
        Choisir
      </button>
    </form>
  );
}
