// /api/weather.js
export default async function handler(req, res) {
    // Set CORS and cache headers
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const site = req.headers?.['sec-fetch-site'];
    if (site && site !== 'same-origin' && site !== 'none') {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(403).json({fallback:true});
    }
    // Cache for 10 minutes (600 seconds) - weather doesn't change minute-to-minute
    res.setHeader('Cache-Control', 's-maxage=600');

    // Your WeatherAPI.com key (keep this secure on the server)
    const API_KEY = process.env.WEATHERAPI_KEY;

    if (!API_KEY) {
        console.error('WeatherAPI key is missing.');
        // Return a fallback response instead of an error
        return res.status(503).json({
            fallback: true,
            message: 'WeatherAPI key not configured.'
        });
    }

    // Use the FORECAST endpoint to get "current" weather, matching the widget
    // 'aqi=no' and 'alerts=no' are optional but keep the response small
    const url = `https://api.weatherapi.com/v1/forecast.json?key=${API_KEY}&q=Indore&days=1&aqi=no&alerts=no`;

    try {
        const response = await fetch(url);
        const data = await response.json();

        // Check if the API call was successful
        if (response.ok && data.current) {
            // Extract the required data. The 'current' object from forecast.json is identical.
            const currentWeather = data.current;
            res.status(200).json({
                temp: Math.round(currentWeather.temp_c),
                humidity: currentWeather.humidity,
                // Wind speed in kph is directly available in the 'current' object
                wind: Math.round(currentWeather.wind_kph),
                condition: currentWeather.condition.text,
                last_updated: currentWeather.last_updated,
                source: 'weatherapi_forecast'
            });
        } else {
            // If the API returns an error (e.g., invalid key, city not found)
            console.error('WeatherAPI Error:');
            res.status(503).json({ fallback: true,
                message: 'Could not fetch live weather data.'
            });
        }
    } catch (error) {
        // Catch any network or other errors
        console.error('Failed to fetch weather:');
        res.status(503).json({
            fallback: true,
            message: 'Network error fetching weather data.'
        });
    }
}