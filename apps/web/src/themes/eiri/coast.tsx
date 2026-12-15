import { buoyMotion, cloudBanks, coastArt } from '@tonnta/data';
import type { ForecastWeather } from '@tonnta/data';
import type { HourlyConditions } from '@tonnta/types';

interface CoastProps {
  night: boolean;
  weather: ForecastWeather | undefined;
}

export function WeatherSky({ weather, night }: CoastProps) {
  if (!weather || weather.sky === 'clear') return null;
  const { sky } = weather;
  const snow = sky === 'snow';
  const wet = sky === 'rain' || sky === 'storm' || snow;
  return (
    <div
      aria-hidden
      className="coast-sky"
      data-sky={sky}
      style={{ color: night ? '#899ab9' : '#f1f3ed' }}
    >
      {sky !== 'fog' && (
        <svg
          style={{ position: 'absolute', bottom: 10, height: 'min(90px, 26vw)' }}
          viewBox="0 0 640 200"
          preserveAspectRatio="none"
          width="100%"
          height="100%"
          fill="currentColor"
        >
          {cloudBanks(sky === 'partial').map(({ d, opacity }) => (
            <path key={d} d={d} opacity={opacity} />
          ))}
        </svg>
      )}
      {wet && (
        <svg
          className="coast-fall"
          width="100%"
          height="100%"
          stroke="#fafbff"
          strokeLinecap="round"
          strokeWidth={snow ? 3 : 1.2}
        >
          {Array.from({ length: 74 }, (_, i) => (
            <line
              key={i}
              x1={`${(i * 37) % 101}%`}
              y1={`${(i * 17) % 98}%`}
              x2={`${((i * 37) % 101) - (snow ? 0 : 0.5)}%`}
              y2={`${((i * 17) % 98) + (snow ? 0.25 : 3)}%`}
            />
          ))}
        </svg>
      )}
    </div>
  );
}

interface FigureProps {
  kind: 'lion' | 'buoy' | 'porpoise';
  night: boolean;
  motion?: React.CSSProperties;
}

function Figure({ kind, night, motion }: FigureProps) {
  return (
    <g style={motion} className={`coast-${kind}`}>
      {night && kind === 'buoy' && (
        <g fill="#ffda74">
          <circle cy="-36" r="13" opacity=".13" />
          <circle cy="-36" r="7" opacity=".25" />
        </g>
      )}
      {coastArt(kind, night).map(({ fill, d }) => (
        <path key={d} d={d} fill={fill} />
      ))}
    </g>
  );
}

export function Coast({
  night,
  weather,
  hour,
}: CoastProps & { hour: HourlyConditions | undefined }) {
  const { duration, lift, tilt } = buoyMotion(hour);
  const motion = {
    '--bob': lift + 'px',
    '--tilt': tilt + 'deg',
    '--cycle': duration + 'ms',
    animationName: duration === 0 ? 'none' : undefined,
  };
  return (
    <div className="coast-water" aria-hidden>
      <svg width="100%" height="100%">
        <svg x="75%" y="0" width="64" height="96" overflow="visible">
          <g transform="translate(0 76)">
            <ellipse cy="2" rx="26" ry="3" fill="#062732" opacity=".52" />
            <Figure motion={motion} kind="buoy" night={night} />
            <path fill="#cbfbf4" opacity=".75" d="M-31 0Q-5 5 26 0Q17 5 -31 0M-9 7L13 6L4 8Z" />
            <path fill="#ff9460" opacity=".7" d="M-7 5H8L-3 7ZM-4 9H6L0 11Z" />
          </g>
        </svg>
        {weather?.sky !== 'storm' && (
          <svg x="0" y="1" width="250" height="80" viewBox="-90 -75 250 80" overflow="hidden">
            <Figure kind="lion" night={night} />
            <Figure kind="porpoise" night={night} />
            <path className="coast-wake" fill="#cdf8fa" d="M-26 1Q0 5 25 0Q16 7 -26 1" />
            <path
              className="coast-spray"
              fill="#cdf8fa"
              d="M110 3Q121 -2 117 -8L126 -2L132 -12L131 -2L146 -8Q137 -4 136 3Z"
            />
          </svg>
        )}
      </svg>
    </div>
  );
}
