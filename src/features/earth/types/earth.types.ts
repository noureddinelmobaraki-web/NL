/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

export type EarthEngine = 'maplibre' | 'cesium';

export type EarthSensorMode = 'optical' | 'crt' | 'nvg' | 'flir';

export type EarthLayerId =
  | 'flights'
  | 'satellites'
  | 'launches'
  | 'space_weather'
  | 'earthquakes'
  | 'disasters'
  | 'cables'
  | 'chokepoints'
  | 'webcams'
  | 'live_news'
  | 'radio_live'
  | 'weather_radar'
  | 'solar_terminator';

export interface EarthCameraTarget {
  lat: number;
  lon: number;
  zoom: number;
  pitch: number;
  bearing?: number;
  /** Incrementing token to force flyTo even when coordinates match previous target */
  seq: number;
}

export interface EarthViewportTelemetry {
  lat: number;
  lon: number;
  zoom: number;
  altitudeKm: number;
  pitch?: number;
  bearing?: number;
}

export type EarthCameraActionKind = 'zoomIn' | 'zoomOut' | 'resetNorth' | 'toggleTilt';

export interface EarthCameraAction {
  kind: EarthCameraActionKind;
  seq: number;
}

export interface EarthConfig {
  ok: boolean;
  hasCesiumIon: boolean;
  cesiumIonToken: string | null;
  hasWindyWebcams: boolean;
}

export interface EarthFlightRecord {
  hex: string;
  flight: string;
  registration: string;
  type: string;
  desc: string;
  lat: number;
  lon: number;
  altBaro: number;
  gs: number;
  track: number;
  squawk: string;
  category: string;
  mil: boolean;
  updatedAtMs: number;
}

export interface EarthAircraftEnrichment {
  hex: string;
  manufacturer?: string;
  model?: string;
  owner?: string;
  country?: string;
  registration?: string;
  photoUrl?: string;
  photographer?: string;
  photoLink?: string;
}

export interface EarthOmmSatellite {
  OBJECT_NAME: string;
  OBJECT_ID?: string;
  NORAD_CAT_ID: number | string;
  EPOCH: string;
  MEAN_MOTION: number;
  ECCENTRICITY: number;
  INCLINATION: number;
  RA_OF_ASC_NODE: number;
  ARG_OF_PERICENTER: number;
  MEAN_ANOMALY: number;
  EPHEMERIS_TYPE?: number;
  CLASSIFICATION_TYPE?: string;
  ELEMENT_SET_NO?: number;
  REV_AT_EPOCH?: number;
  BSTAR: number;
  MEAN_MOTION_DOT: number;
  MEAN_MOTION_DDOT: number;
}

export interface EarthSatellitePoint {
  noradId: number;
  name: string;
  lat: number;
  lon: number;
  altitudeKm: number;
  velocityKmS: number;
  isIss: boolean;
  inclinationDeg: number;
  periodMin: number;
}

export interface EarthEarthquakePoint {
  id: string;
  title: string;
  place: string;
  mag: number;
  depthKm: number;
  timeMs: number;
  lat: number;
  lon: number;
  tsunami: boolean;
  url: string;
}

export interface EarthDisasterPoint {
  id: string;
  title: string;
  category: string;
  categoryId: string;
  alertLevel?: string;
  colorCode?: string;
  date: string;
  source: string;
  link: string;
  lat: number;
  lon: number;
}

export interface EarthChokepoint {
  id: string;
  name: string;
  nameEn: string;
  lat: number;
  lon: number;
  region: string;
  dailyVessels: string;
  significance: string;
}

export interface EarthLaunchPoint {
  id: string;
  name: string;
  net: string;
  status: string;
  provider: string;
  rocket: string;
  mission: string;
  missionDesc: string;
  padName: string;
  locationName: string;
  image: string;
  lat: number;
  lon: number;
}

export interface EarthWebcamPoint {
  id: string;
  title: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  imageUrl: string;
  thumbnailUrl?: string;
  videoUrl?: string;
  playerUrl?: string;
  source: string;
  provider?: string;
  youtubeVideoId?: string;
  embedUrl?: string;
  isLive?: boolean;
}

export interface EarthCountryTvHub {
  id: string;
  countryCode: string;
  countryNameAr: string;
  countryNameEn: string;
  flag: string;
  lat: number;
  lon: number;
  m3uUrl: string;
  channelCountHint?: number;
}

export interface EarthUserLocation {
  lat: number;
  lon: number;
  accuracy?: number;
  updatedAt: number;
}

export interface EarthLiveNewsChannel {
  id: string;
  name: string;
  city: string;
  country: string;
  language: string;
  lat: number;
  lon: number;
  streamUrl: string;
  fallbackUrl?: string;
  watchUrl?: string;
}

export interface EarthRadioPin {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  tags: string;
  bitrate: number;
  codec: string;
  favicon: string;
  streamUrl: string;
  lat: number;
  lon: number;
}

export interface EarthPlaceResult {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lon: number;
  summary?: string;
  thumbnail?: string;
  wikiUrl?: string;
  category?: string;
}

export interface WeatherRadarInfo {
  host: string;
  time: number;
  path: string;
  colorScheme: number;
  maxzoom: number;
  tileUrlTemplate: string;
}

export interface SpaceWeatherInfo {
  timeTag: string;
  kpIndex: number;
  scale: string;
}

export type EarthEntity =
  | { kind: 'flight'; data: EarthFlightRecord }
  | { kind: 'satellite'; data: EarthSatellitePoint }
  | { kind: 'earthquake'; data: EarthEarthquakePoint }
  | { kind: 'disaster'; data: EarthDisasterPoint }
  | { kind: 'cable'; data: { id: string; name: string; color?: string; lat: number; lon: number } }
  | { kind: 'chokepoint'; data: EarthChokepoint }
  | { kind: 'launch'; data: EarthLaunchPoint }
  | { kind: 'webcam'; data: EarthWebcamPoint }
  | { kind: 'live_news'; data: EarthLiveNewsChannel }
  | { kind: 'country_tv'; data: EarthCountryTvHub }
  | { kind: 'radio_live'; data: EarthRadioPin }
  | { kind: 'place'; data: EarthPlaceResult };

export interface EarthLayerDataBundle {
  flights: EarthFlightRecord[];
  satellites: EarthSatellitePoint[];
  earthquakes: EarthEarthquakePoint[];
  disasters: EarthDisasterPoint[];
  cablesGeoJson: GeoJSON.FeatureCollection | null;
  chokepoints: EarthChokepoint[];
  launches: EarthLaunchPoint[];
  webcams: EarthWebcamPoint[];
  liveNews: EarthLiveNewsChannel[];
  countryTvHubs: EarthCountryTvHub[];
  radioStations: EarthRadioPin[];
  weatherRadar: WeatherRadarInfo | null;
  spaceWeather: SpaceWeatherInfo | null;
  solarTerminator: GeoJSON.FeatureCollection;
}

export interface EarthBookmark {
  id: string;
  label: string;
  iso2?: string;
  lat: number;
  lon: number;
  zoom: number;
  pitch: number;
  preferCesium?: boolean;
  trackIss?: boolean;
}

export interface EarthAiCommandPayload {
  action: 'flyTo' | 'toggleLayer' | 'setSensor' | 'info';
  lat?: number;
  lon?: number;
  zoom?: number;
  enableLayers?: EarthLayerId[];
  disableLayers?: EarthLayerId[];
  sensor?: EarthSensorMode;
  narrationAr: string;
}

export type EarthCameraLock =
  | { mode: 'cockpit'; hex: string; label: string }
  | { mode: 'orbit'; noradId: number; label: string };


