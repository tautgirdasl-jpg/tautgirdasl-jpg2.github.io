
import { WeatherData, WeatherForecastDay, HourlyForecast } from "../types";

/**
 * Maps WMO weather codes from Open-Meteo to our custom icon types.
 * WMO Code interpretation: https://open-meteo.com/en/docs
 */
const mapWmoToIcon = (code: number): 'sunny' | 'cloudy' | 'rainy' | 'stormy' | 'snowy' => {
  if (code === 0) return 'sunny';
  if ([1, 2, 3, 45, 48].includes(code)) return 'cloudy';
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return 'rainy';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snowy';
  if ([95, 96, 99].includes(code)) return 'stormy';
  return 'cloudy';
};

const mapWmoToCondition = (code: number): string => {
  const map: Record<number, string> = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Depositing rime fog',
    51: 'Light drizzle',
    53: 'Moderate drizzle',
    55: 'Dense drizzle',
    61: 'Slight rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    71: 'Slight snow fall',
    73: 'Moderate snow fall',
    75: 'Heavy snow fall',
    77: 'Snow grains',
    80: 'Slight rain showers',
    81: 'Moderate rain showers',
    82: 'Violent rain showers',
    85: 'Slight snow showers',
    86: 'Heavy snow showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with slight hail',
    99: 'Thunderstorm with heavy hail',
  };
  return map[code] || 'Unknown';
};

export const fetchWeatherWithGemini = async (location: string): Promise<WeatherData> => {
  try {
    // 1. Geocoding: Find Lat/Lon for the city name
    const geoResponse = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1&language=en&format=json`);
    const geoData = await geoResponse.json();

    if (!geoData.results || geoData.results.length === 0) {
      throw new Error("Location not found");
    }

    const { latitude, longitude, name, country } = geoData.results[0];

    // 2. Fetch Weather Data
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&hourly=temperature_2m,weather_code&timezone=auto`;
    const weatherResponse = await fetch(weatherUrl);
    const weatherData = await weatherResponse.json();

    // 3. Transform to App Structure
    const forecast: WeatherForecastDay[] = weatherData.daily.time.map((dateStr: string, i: number) => {
      const dateObj = new Date(dateStr);
      
      // Filter hourly data for this specific day (8 slots: roughly every 3 hours)
      const dayStartIdx = i * 24;
      const hourly: HourlyForecast[] = [];
      for (let h = 0; h < 24; h += 3) {
        const idx = dayStartIdx + h;
        hourly.push({
          time: weatherData.hourly.time[idx].split('T')[1],
          temp: Math.round(weatherData.hourly.temperature_2m[idx]),
          condition: mapWmoToCondition(weatherData.hourly.weather_code[idx]),
          iconType: mapWmoToIcon(weatherData.hourly.weather_code[idx])
        });
      }

      return {
        date: dateStr,
        day: dateObj.toLocaleDateString('en-US', { weekday: 'long' }),
        high: Math.round(weatherData.daily.temperature_2m_max[i]),
        low: Math.round(weatherData.daily.temperature_2m_min[i]),
        condition: mapWmoToCondition(weatherData.daily.weather_code[i]),
        iconType: mapWmoToIcon(weatherData.daily.weather_code[i]),
        hourly
      };
    });

    return {
      location: `${name}, ${country}`,
      current: {
        temp: Math.round(weatherData.current.temperature_2m),
        condition: mapWmoToCondition(weatherData.current.weather_code),
        humidity: weatherData.current.relative_humidity_2m,
        wind: `${weatherData.current.wind_speed_10m} km/h`
      },
      forecast,
      sources: [], // Open-Meteo usage typically doesn't require individual source links per search
      rawSummary: `Current conditions in ${name} are ${mapWmoToCondition(weatherData.current.weather_code).toLowerCase()}.`
    };
  } catch (error) {
    console.error("Weather Fetch Error:", error);
    throw error;
  }
};
