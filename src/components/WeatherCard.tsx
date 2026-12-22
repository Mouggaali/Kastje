import type { DayWeather } from '../types';

interface Props {
  label: string;
  weather: DayWeather;
  selected: boolean;
  onSelect: () => void;
}

/** Dag met temperatuur; tik erop om de outfit voor die dag te zien. */
export function WeatherCard({ label, weather, selected, onSelect }: Props) {
  return (
    <button className={selected ? 'day day--selected' : 'day'} onClick={onSelect} aria-pressed={selected}>
      {label} <span className="day-temp">{weather.feelsLike}°</span>
    </button>
  );
}
