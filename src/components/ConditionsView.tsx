import { Fragment } from 'react';

import { useSettings } from '@/context/settings';
import type { LogDraft } from '@/db/types';
import { moonEmoji, moonPhaseName } from '@/lib/astro';
import { compass, formatPercent, formatTime, weatherDescription } from '@/lib/format';
import { EMPTY, formatQuantity } from '@/lib/units';

import { InfoRow, Notice, Section } from './ui';

type Conditions = Pick<
  LogDraft,
  | 'fished_at'
  | 'air_temp_c'
  | 'feels_like_c'
  | 'humidity_pct'
  | 'pressure_hpa'
  | 'pressure_trend'
  | 'wind_speed_kmh'
  | 'wind_dir_deg'
  | 'wind_gust_kmh'
  | 'cloud_cover_pct'
  | 'precip_mm'
  | 'weather_code'
  | 'wave_height_m'
  | 'wave_period_s'
  | 'wave_dir_deg'
  | 'swell_height_m'
  | 'swell_period_s'
  | 'swell_dir_deg'
  | 'sea_surface_temp_c'
  | 'tide_station_name'
  | 'tide_station_dist_km'
  | 'tide_stage'
  | 'tide_height_m'
  | 'tide_prev_type'
  | 'tide_prev_at'
  | 'tide_prev_height_m'
  | 'tide_next_type'
  | 'tide_next_at'
  | 'tide_next_height_m'
  | 'moon_phase'
  | 'moon_illumination'
  | 'sunrise_at'
  | 'sunset_at'
>;

const TIDE_LABEL = { H: 'High', L: 'Low' } as const;

/** Read-only display of weather, ocean, tide and sun/moon sections. */
export function ConditionsView({ log, hideEditable }: { log: Conditions; hideEditable?: boolean }) {
  const { units } = useSettings();
  const q = (kind: Parameters<typeof formatQuantity>[0], v: number | null) =>
    formatQuantity(kind, v, units);

  const hasWeather = log.air_temp_c != null || log.weather_code != null || log.wind_speed_kmh != null;
  const hasOcean = log.wave_height_m != null || log.sea_surface_temp_c != null;
  const hasTide = log.tide_station_name != null;
  const hasAstro = log.moon_phase != null;

  const wind =
    log.wind_speed_kmh == null
      ? EMPTY
      : `${q('speed', log.wind_speed_kmh)} ${compass(log.wind_dir_deg)}` +
        (log.wind_gust_kmh != null ? `, gusts ${q('speed', log.wind_gust_kmh)}` : '');

  return (
    <Fragment>
      {hasWeather && (
        <Section title="Weather">
          <InfoRow label="Sky" value={weatherDescription(log.weather_code)} />
          {!hideEditable && (
            <InfoRow
              label="Air temp"
              value={
                q('temp', log.air_temp_c) +
                (log.feels_like_c != null ? ` (feels ${q('temp', log.feels_like_c)})` : '')
              }
            />
          )}
          {!hideEditable && <InfoRow label="Wind" value={wind} />}
          {hideEditable && log.wind_dir_deg != null && (
            <InfoRow
              label="Wind direction / gusts"
              value={`${compass(log.wind_dir_deg)}${log.wind_gust_kmh != null ? ` · ${q('speed', log.wind_gust_kmh)}` : ''}`}
            />
          )}
          {!hideEditable && <InfoRow label="Pressure" value={q('pressure', log.pressure_hpa)} />}
          {log.pressure_trend && <InfoRow label="Pressure trend" value={capitalize(log.pressure_trend)} />}
          <InfoRow label="Cloud cover" value={log.cloud_cover_pct == null ? EMPTY : `${log.cloud_cover_pct}%`} />
          <InfoRow label="Precipitation (last hr)" value={q('precip', log.precip_mm)} />
          <InfoRow label="Humidity" value={log.humidity_pct == null ? EMPTY : `${log.humidity_pct}%`} />
        </Section>
      )}

      {hasOcean && (
        <Section title="Ocean">
          {!hideEditable && <InfoRow label="Waves" value={waveText(log.wave_height_m, log.wave_period_s, log.wave_dir_deg, q)} />}
          {hideEditable && log.wave_period_s != null && (
            <InfoRow label="Wave period / dir" value={`${log.wave_period_s.toFixed(0)}s ${compass(log.wave_dir_deg)}`} />
          )}
          <InfoRow label="Swell" value={waveText(log.swell_height_m, log.swell_period_s, log.swell_dir_deg, q)} />
          {!hideEditable && <InfoRow label="Sea surface temp" value={q('temp', log.sea_surface_temp_c)} />}
        </Section>
      )}

      {hasTide && (
        <Section title="Tide">
          <InfoRow
            label="Stage"
            value={
              log.tide_stage
                ? `${capitalize(log.tide_stage)} (${log.tide_stage === 'rising' ? 'incoming' : 'outgoing'})`
                : EMPTY
            }
          />
          <InfoRow label="Est. height" value={q('tide', log.tide_height_m)} />
          {log.tide_prev_type && (
            <InfoRow
              label={`Last ${TIDE_LABEL[log.tide_prev_type].toLowerCase()}`}
              value={`${formatTime(log.tide_prev_at)} · ${q('tide', log.tide_prev_height_m)}`}
            />
          )}
          {log.tide_next_type && (
            <InfoRow
              label={`Next ${TIDE_LABEL[log.tide_next_type].toLowerCase()}`}
              value={`${formatTime(log.tide_next_at)} · ${q('tide', log.tide_next_height_m)}`}
            />
          )}
          <Notice>
            NOAA station: {log.tide_station_name} ({q('distance', log.tide_station_dist_km)} away).
            Heights relative to MLLW.
          </Notice>
        </Section>
      )}

      {hasAstro && (
        <Section title="Sun & moon">
          <InfoRow
            label="Moon"
            value={`${moonEmoji(log.moon_phase!)} ${moonPhaseName(log.moon_phase!)} · ${formatPercent(log.moon_illumination)} lit`}
          />
          <InfoRow label="Sunrise" value={formatTime(log.sunrise_at)} />
          <InfoRow label="Sunset" value={formatTime(log.sunset_at)} />
        </Section>
      )}
    </Fragment>
  );
}

function waveText(
  height: number | null,
  period: number | null,
  dir: number | null,
  q: (kind: 'wave', v: number | null) => string,
) {
  if (height == null) return EMPTY;
  const parts = [q('wave', height)];
  if (period != null) parts.push(`@ ${period.toFixed(0)}s`);
  if (dir != null) parts.push(`from ${compass(dir)}`);
  return parts.join(' ');
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
