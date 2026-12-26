/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Progressive live data orchestrator for NL Earth («عين الإله»).
 * Strict rule: NEVER fetches any layer's network API until the user activates that layer.
 * Default active on open: Satellite Globe + Solar Terminator + Live Earthquakes.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { isTimeFrozen } from '../../../utils/timeFreezeController';
import {
  STATIC_CHOKEPOINTS,
  fetchCablesAndChokepoints,
  fetchDisastersAndVolcanoes,
  fetchEarthConfig,
  fetchEarthquakes,
  fetchPublicWebcams,
  fetchSatelliteOmmCatalog,
  fetchUpcomingLaunches,
  fetchWeatherRadarAndSpaceWeather,
} from '../services/earthApiService';
import {
  GLOBAL_FLIGHTS_ZOOM_THRESHOLD,
  extrapolateFlightsDeadReckoning,
  fetchFlightsNearPoint,
} from '../layers/aviationLayer';
import {
  GLOBAL_LIVE_NEWS_CHANNELS,
  WORLD_COUNTRY_TV_HUBS,
  fetchGeoRadioStations,
} from '../layers/mediaLayers';
import {
  compileOmmCatalog,
  propagateSatellites,
  type CompiledSatellite,
} from '../layers/satelliteLayer';
import { buildSolarTerminatorGeoJson } from '../utils/solarTerminator';
import { useEarthStore } from '../store/useEarthStore';
import type {
  EarthChokepoint,
  EarthDisasterPoint,
  EarthEarthquakePoint,
  EarthFlightRecord,
  EarthLaunchPoint,
  EarthLayerDataBundle,
  EarthRadioPin,
  EarthSatellitePoint,
  EarthWebcamPoint,
} from '../types/earth.types';

const STABLE_LIVE_NEWS = [...GLOBAL_LIVE_NEWS_CHANNELS];
const STABLE_COUNTRY_TV_HUBS = [...WORLD_COUNTRY_TV_HUBS];

export function useEarthDataLayers(): EarthLayerDataBundle {
  const activeLayers = useEarthStore((s) => s.activeLayers);
  const flightsMode = useEarthStore((s) => s.flightsMode);
  const satelliteGroup = useEarthStore((s) => s.satelliteGroup);
  const weatherRadar = useEarthStore((s) => s.weatherRadar);
  const spaceWeather = useEarthStore((s) => s.spaceWeather);

  const setConfig = useEarthStore((s) => s.setConfig);
  const setLayerCount = useEarthStore((s) => s.setLayerCount);
  const setLayerLoading = useEarthStore((s) => s.setLayerLoading);
  const setWeatherRadar = useEarthStore((s) => s.setWeatherRadar);
  const setSpaceWeather = useEarthStore((s) => s.setSpaceWeather);

  const [earthquakes, setEarthquakes] = useState<EarthEarthquakePoint[]>([]);
  const [disasters, setDisasters] = useState<EarthDisasterPoint[]>([]);
  const [cablesGeoJson, setCablesGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [chokepoints, setChokepoints] = useState<EarthChokepoint[]>([...STATIC_CHOKEPOINTS]);
  const [launches, setLaunches] = useState<EarthLaunchPoint[]>([]);
  const [webcams, setWebcams] = useState<EarthWebcamPoint[]>([]);
  const [radioStations, setRadioStations] = useState<EarthRadioPin[]>([]);
  const [flights, setFlights] = useState<EarthFlightRecord[]>([]);
  const [satellites, setSatellites] = useState<EarthSatellitePoint[]>([]);
  const [solarTerminator, setSolarTerminator] = useState<GeoJSON.FeatureCollection>(() =>
    buildSolarTerminatorGeoJson(new Date()),
  );

  // Refs to hold raw snapshots without re-triggering network calls
  const rawFlightsRef = useRef<EarthFlightRecord[]>([]);
  const compiledSatsRef = useRef<CompiledSatellite[]>([]);
  const loadedSatGroupRef = useRef<'stations' | 'active' | null>(null);
  const loadedCablesRef = useRef(false);
  const loadedDisastersRef = useRef(false);
  const loadedLaunchesRef = useRef(false);
  const loadedRadioRef = useRef(false);
  const lastFlightsQueryRef = useRef<{
    lat: number;
    lon: number;
    zoom: number;
    mode: 'all' | 'mil';
    scope: 'global' | 'point' | 'mil';
  } | null>(null);
  const loadedWebcamsRef = useRef(false);

  // 1. Fetch Earth runtime config once on mount (checks Cesium Ion availability)
  useEffect(() => {
    const controller = new AbortController();
    fetchEarthConfig(controller.signal)
      .then((cfg) => setConfig(cfg))
      .catch(() => {});
    return () => controller.abort();
  }, [setConfig]);

  // 2. Solar Terminator — pure math, refreshed every 60s when enabled
  useEffect(() => {
    if (!activeLayers.solar_terminator) return;
    setSolarTerminator(buildSolarTerminatorGeoJson(new Date()));
    setLayerCount('solar_terminator', 1);
    const id = window.setInterval(() => {
      if (isTimeFrozen()) return;
      setSolarTerminator(buildSolarTerminatorGeoJson(new Date()));
    }, 60_000);
    return () => window.clearInterval(id);
  }, [activeLayers.solar_terminator, setLayerCount]);

  // 3. Live Earthquakes (default ON) — refreshes every 180s
  useEffect(() => {
    if (!activeLayers.earthquakes) return;
    let cancelled = false;
    const controller = new AbortController();

    const load = async () => {
      setLayerLoading('earthquakes', true);
      try {
        const list = await fetchEarthquakes(controller.signal);
        if (!cancelled) {
          setEarthquakes(list);
          setLayerCount('earthquakes', list.length);
        }
      } catch {
        // Keep last good state
      } finally {
        if (!cancelled) setLayerLoading('earthquakes', false);
      }
    };

    void load();
    const id = window.setInterval(() => {
      if (isTimeFrozen()) return;
      void load();
    }, 180_000);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(id);
    };
  }, [activeLayers.earthquakes, setLayerCount, setLayerLoading]);

  // 4. Aviation (Smart Sparse Global Flights <5.5 zoom ⇄ Full Local Density >=5.5 + 2s Dead Reckoning)
  useEffect(() => {
    if (!activeLayers.flights) {
      rawFlightsRef.current = [];
      lastFlightsQueryRef.current = null;
      setFlights([]);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const fetchNow = async (lat: number, lon: number, zoom: number) => {
      setLayerLoading('flights', true);
      const scope: 'global' | 'point' | 'mil' =
        flightsMode === 'mil'
          ? 'mil'
          : zoom < GLOBAL_FLIGHTS_ZOOM_THRESHOLD
            ? 'global'
            : 'point';
      try {
        const list = await fetchFlightsNearPoint(
          lat,
          lon,
          flightsMode,
          250,
          controller.signal,
          zoom,
        );
        if (!cancelled) {
          rawFlightsRef.current = list;
          lastFlightsQueryRef.current = { lat, lon, zoom, mode: flightsMode, scope };
          setFlights(list);
          setLayerCount('flights', list.length);
        }
      } catch {
        // Keep last state
      } finally {
        if (!cancelled) setLayerLoading('flights', false);
      }
    };

    const initialViewport = useEarthStore.getState().viewport;
    void fetchNow(initialViewport.lat, initialViewport.lon, initialViewport.zoom);

    const pollId = window.setInterval(() => {
      if (isTimeFrozen()) return;
      const vp = useEarthStore.getState().viewport;
      void fetchNow(vp.lat, vp.lon, vp.zoom);
    }, 20_000);

    const drId = window.setInterval(() => {
      if (isTimeFrozen()) return;
      if (rawFlightsRef.current.length > 0) {
        setFlights(extrapolateFlightsDeadReckoning(rawFlightsRef.current, Date.now()));
      }
    }, 2_000);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(pollId);
      window.clearInterval(drId);
    };
  }, [activeLayers.flights, flightsMode, setLayerCount, setLayerLoading]);

  // Re-query flights cleanly when crossing the 5.5 zoom threshold (global ⇄ local) or panning locally
  // Uses transient store subscription so pan/zoom frames never re-render useEarthDataLayers / EarthPage.
  useEffect(() => {
    if (!activeLayers.flights) return;

    let timer: number | null = null;
    let controller: AbortController | null = null;

    const unsubscribe = useEarthStore.subscribe((state, prevState) => {
      const vp = state.viewport;
      if (vp === prevState.viewport) return;

      const prev = lastFlightsQueryRef.current;
      if (!prev) return;

      const nextScope: 'global' | 'point' | 'mil' =
        flightsMode === 'mil'
          ? 'mil'
          : vp.zoom < GLOBAL_FLIGHTS_ZOOM_THRESHOLD
            ? 'global'
            : 'point';

      const crossedZoomMode = prev.scope !== nextScope;
      const crossedMilDensity =
        flightsMode === 'mil' && ((prev.zoom < 4 && vp.zoom >= 4) || (prev.zoom >= 4 && vp.zoom < 4));
      const pannedFarLocally =
        nextScope === 'point' && Math.hypot(vp.lat - prev.lat, vp.lon - prev.lon) >= 2.2;

      if (!crossedZoomMode && !crossedMilDensity && !pannedFarLocally) return;

      if (timer !== null) window.clearTimeout(timer);
      controller?.abort();

      const nextController = new AbortController();
      controller = nextController;
      const delayMs = crossedZoomMode || crossedMilDensity ? 320 : 800;

      timer = window.setTimeout(async () => {
        timer = null;
        setLayerLoading('flights', true);
        try {
          const list = await fetchFlightsNearPoint(
            vp.lat,
            vp.lon,
            flightsMode,
            250,
            nextController.signal,
            vp.zoom,
          );
          if (nextController.signal.aborted) return;
          rawFlightsRef.current = list;
          lastFlightsQueryRef.current = {
            lat: vp.lat,
            lon: vp.lon,
            zoom: vp.zoom,
            mode: flightsMode,
            scope: nextScope,
          };
          setFlights(list);
          setLayerCount('flights', list.length);
        } catch {
          // Ignore aborted pan/zoom fetch
        } finally {
          if (controller === nextController) {
            setLayerLoading('flights', false);
          }
        }
      }, delayMs);
    });

    return () => {
      unsubscribe();
      if (timer !== null) window.clearTimeout(timer);
      controller?.abort();
    };
  }, [activeLayers.flights, flightsMode, setLayerCount, setLayerLoading]);

  // 5. Satellites (CelesTrak OMM JSON + local 2s SGP4 propagation)
  useEffect(() => {
    if (!activeLayers.satellites) return;
    let cancelled = false;
    const controller = new AbortController();

    const ensureCatalogAndPropagate = async () => {
      if (loadedSatGroupRef.current !== satelliteGroup || compiledSatsRef.current.length === 0) {
        setLayerLoading('satellites', true);
        try {
          const omm = await fetchSatelliteOmmCatalog(satelliteGroup, controller.signal);
          if (cancelled) return;
          compiledSatsRef.current = compileOmmCatalog(omm);
          loadedSatGroupRef.current = satelliteGroup;
        } catch {
          // Keep existing compiled catalog if any
        } finally {
          if (!cancelled) setLayerLoading('satellites', false);
        }
      }
      if (!cancelled) {
        const pts = propagateSatellites(compiledSatsRef.current, new Date());
        setSatellites(pts);
        setLayerCount('satellites', pts.length);
      }
    };

    void ensureCatalogAndPropagate();

    const tickId = window.setInterval(() => {
      if (isTimeFrozen() || (typeof document !== 'undefined' && document.hidden)) return;
      if (compiledSatsRef.current.length > 0) {
        const pts = propagateSatellites(compiledSatsRef.current, new Date());
        setSatellites(pts);
        setLayerCount('satellites', pts.length);
      }
    }, 2_000);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(tickId);
    };
  }, [activeLayers.satellites, satelliteGroup, setLayerCount, setLayerLoading]);

  // 6. Disasters & Volcanoes (NASA EONET + USGS HANS)
  useEffect(() => {
    if (!activeLayers.disasters) return;
    if (loadedDisastersRef.current && disasters.length > 0) return;

    let cancelled = false;
    const controller = new AbortController();
    setLayerLoading('disasters', true);
    fetchDisastersAndVolcanoes(controller.signal)
      .then((list) => {
        if (!cancelled) {
          loadedDisastersRef.current = true;
          setDisasters(list);
          setLayerCount('disasters', list.length);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLayerLoading('disasters', false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeLayers.disasters, disasters.length, setLayerCount, setLayerLoading]);

  // 7. Submarine Cables & Maritime Chokepoints
  useEffect(() => {
    if (activeLayers.chokepoints) {
      setLayerCount('chokepoints', chokepoints.length);
    }
    if (activeLayers.cables && cablesGeoJson && cablesGeoJson.features.length > 0) {
      setLayerCount('cables', cablesGeoJson.features.length);
    }
    if (!activeLayers.cables && !activeLayers.chokepoints) return;
    if (loadedCablesRef.current) return;

    let cancelled = false;
    const controller = new AbortController();
    if (activeLayers.cables) setLayerLoading('cables', true);

    fetchCablesAndChokepoints(controller.signal)
      .then(({ cables, chokepoints: nextChokepoints }) => {
        if (!cancelled) {
          if (cables.features.length > 0) {
            loadedCablesRef.current = true;
          }
          setCablesGeoJson(cables);
          setChokepoints(nextChokepoints);
          setLayerCount('cables', cables.features.length);
          setLayerCount('chokepoints', nextChokepoints.length);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLayerLoading('cables', false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeLayers.cables, activeLayers.chokepoints, cablesGeoJson, chokepoints.length, setLayerCount, setLayerLoading]);

  // 8. Weather Radar (RainViewer) & Space Weather (NOAA SWPC Kp)
  useEffect(() => {
    if (!activeLayers.weather_radar && !activeLayers.space_weather) return;
    let cancelled = false;
    const controller = new AbortController();

    const load = async () => {
      if (activeLayers.weather_radar) setLayerLoading('weather_radar', true);
      if (activeLayers.space_weather) setLayerLoading('space_weather', true);
      try {
        const res = await fetchWeatherRadarAndSpaceWeather(controller.signal);
        if (!cancelled) {
          setWeatherRadar(res.radar);
          setSpaceWeather(res.spaceWeather);
          setLayerCount('weather_radar', res.radar ? 1 : 0);
          setLayerCount('space_weather', res.spaceWeather ? Math.round(res.spaceWeather.kpIndex) : 0);
        }
      } catch {
        // Ignore
      } finally {
        if (!cancelled) {
          setLayerLoading('weather_radar', false);
          setLayerLoading('space_weather', false);
        }
      }
    };

    void load();
    const id = window.setInterval(() => void load(), 600_000);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(id);
    };
  }, [
    activeLayers.weather_radar,
    activeLayers.space_weather,
    setLayerCount,
    setLayerLoading,
    setSpaceWeather,
    setWeatherRadar,
  ]);

  // 9. Upcoming Space Launches (Launch Library v2.3.0)
  useEffect(() => {
    if (!activeLayers.launches) return;
    if (loadedLaunchesRef.current && launches.length > 0) return;

    let cancelled = false;
    const controller = new AbortController();
    setLayerLoading('launches', true);
    fetchUpcomingLaunches(controller.signal)
      .then((list) => {
        if (!cancelled) {
          loadedLaunchesRef.current = true;
          setLaunches(list);
          setLayerCount('launches', list.length);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLayerLoading('launches', false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeLayers.launches, launches.length, setLayerCount, setLayerLoading]);

  // 10. Public Live Webcams (Global Zero-Truncation: Windy 5-region + TfL + Digitraffic + Caltrans + Singapore + Auto-Verified YouTube Live)
  useEffect(() => {
    if (!activeLayers.webcams) return;
    let cancelled = false;
    const controller = new AbortController();

    const load = async () => {
      setLayerLoading('webcams', true);
      try {
        const vp = useEarthStore.getState().viewport;
        const list = await fetchPublicWebcams(
          vp.lat,
          vp.lon,
          250,
          controller.signal,
        );
        if (!cancelled) {
          loadedWebcamsRef.current = true;
          setWebcams(list);
          setLayerCount('webcams', list.length);
        }
      } catch {
        // Keep last loaded list
      } finally {
        if (!cancelled) setLayerLoading('webcams', false);
      }
    };

    if (!loadedWebcamsRef.current || webcams.length === 0) {
      void load();
    }
    const id = window.setInterval(() => void load(), 360_000);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(id);
    };
  }, [activeLayers.webcams, webcams.length, setLayerCount, setLayerLoading]);

  // 11. World TV by Country (84+ countries from /nl-tv) + Live News 24/7 — zero network until user clicks a pin
  useEffect(() => {
    setLayerCount('live_news', WORLD_COUNTRY_TV_HUBS.length);
  }, [setLayerCount]);

  // 12. World Radio Pins (Radio-Browser 450+ geolocated stations)
  useEffect(() => {
    if (!activeLayers.radio_live) return;
    if (loadedRadioRef.current && radioStations.length > 0) return;

    let cancelled = false;
    const controller = new AbortController();
    setLayerLoading('radio_live', true);
    fetchGeoRadioStations(controller.signal)
      .then((list) => {
        if (!cancelled) {
          loadedRadioRef.current = true;
          setRadioStations(list);
          setLayerCount('radio_live', list.length);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLayerLoading('radio_live', false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeLayers.radio_live, radioStations.length, setLayerCount, setLayerLoading]);

  return useMemo<EarthLayerDataBundle>(
    () => ({
      flights,
      satellites,
      earthquakes,
      disasters,
      cablesGeoJson,
      chokepoints,
      launches,
      webcams,
      liveNews: STABLE_LIVE_NEWS,
      countryTvHubs: STABLE_COUNTRY_TV_HUBS,
      radioStations,
      weatherRadar,
      spaceWeather,
      solarTerminator,
    }),
    [
      flights,
      satellites,
      earthquakes,
      disasters,
      cablesGeoJson,
      chokepoints,
      launches,
      webcams,
      radioStations,
      weatherRadar,
      spaceWeather,
      solarTerminator,
    ],
  );
}
