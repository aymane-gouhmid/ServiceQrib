import { useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Circle,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { divIcon, latLngBounds } from "leaflet";
import { Link } from "react-router-dom";

const providerIcon = divIcon({
  className: "map-pin",
  html: "<span></span>",
  iconSize: [26, 32],
  iconAnchor: [13, 30],
});
const activeIcon = divIcon({
  className: "map-pin map-pin-active",
  html: "<span></span>",
  iconSize: [26, 32],
  iconAnchor: [13, 30],
});
const positionIcon = divIcon({
  className: "map-position",
  html: "<span></span>",
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});
export const toLeaflet = (coordinates) => [coordinates[1], coordinates[0]];
function MapEvents({ onSelect }) {
  useMapEvents({
    click(event) {
      onSelect?.([event.latlng.lat, event.latlng.lng]);
    },
  });
  return null;
}
function Recenter({
  center,
  providers,
  autoFit,
  recenterVersion,
  layoutVersion,
}) {
  const map = useMap();
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
      if (autoFit && providers.length) {
        const points = providers
          .filter((p) => p.location?.coordinates?.length === 2)
          .map((p) => toLeaflet(p.location.coordinates));
        if (center) points.push(center);
        if (points.length) {
          map.fitBounds(latLngBounds(points), {
            padding: [35, 35],
            maxZoom: 13,
            animate: false,
          });
          return;
        }
      }
      if (center)
        map.setView(center, Math.max(map.getZoom(), 12), { animate: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [
    map,
    center?.[0],
    center?.[1],
    providers,
    autoFit,
    recenterVersion,
    layoutVersion,
  ]);
  return null;
}
export default function ProviderMap({
  center,
  providers = [],
  radius,
  onSelect,
  autoFit = true,
  activeId,
  onActive,
  recenterVersion,
  layoutVersion,
}) {
  const initial = center || [33.5731, -7.5898];
  return (
    <MapContainer
      center={initial}
      zoom={11}
      scrollWheelZoom
      className="map-container"
      aria-label="Carte des prestataires"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapEvents onSelect={onSelect} />
      <Recenter
        center={center}
        providers={providers}
        autoFit={autoFit}
        recenterVersion={recenterVersion}
        layoutVersion={layoutVersion}
      />
      {center && (
        <>
          <Marker
            position={center}
            icon={positionIcon}
            title="Position sélectionnée"
          >
            <Popup>Position sélectionnée</Popup>
          </Marker>
          {radius && (
            <Circle
              center={center}
              radius={radius * 1000}
              pathOptions={{ color: "#059669", fillOpacity: 0.07 }}
            />
          )}
        </>
      )}
      {providers
        .filter((p) => p.location?.coordinates?.length === 2)
        .map((p) => (
          <Marker
            key={p._id}
            position={toLeaflet(p.location.coordinates)}
            icon={activeId === p._id ? activeIcon : providerIcon}
            title={`Profil de ${p.fullName}`}
            eventHandlers={{
              mouseover: () => onActive?.(p._id),
              mouseout: () => onActive?.(null),
              click: () => onActive?.(p._id),
            }}
          >
            <Popup>
              <strong>{p.fullName}</strong>
              <br />
              {p.profession?.name}
              <br />
              <Link to={`/providers/${p._id}`}>Voir le profil</Link>
            </Popup>
          </Marker>
        ))}
    </MapContainer>
  );
}
