// /api/aqi.js
export default async function handler(req, res) {
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const site = req.headers?.['sec-fetch-site'];
    if (site && site !== 'same-origin' && site !== 'none') {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(403).json({fallback:true});
    }
    res.setHeader('Cache-Control', 's-maxage=1800');

    // Read the token from Vercel Environment Variables (SECURE)
    const API_TOKEN = process.env.AQI_API_TOKEN;
    const STATION_ID = 'india/indore/chhoti-gwaltoli'; // Official CPCB station

    if (!API_TOKEN) {
        console.error('AQI API token is missing from environment variables');
        return res.status(503).json({ fallback: true, 
            error: 'Token not configured. Please add AQI_API_TOKEN to Vercel.' 
        });
    }

    const url = `https://api.waqi.info/feed/${STATION_ID}/?token=${API_TOKEN}`;

    try {
        const response = await fetch(url);
        const data = await response.json();

        if (data.status === 'ok') {
            res.status(200).json({
                aqi: data.data.aqi,
                stationName: data.data.city.name,
                timestamp: data.data.time?.iso || data.data.time?.s || null,
                retrievedAt: new Date().toISOString(),
                source: 'waqi'
            });
        } else {
            console.error('WAQI API Error:');
            res.status(503).json({ fallback: true });
        }
    } catch (error) {
        console.error('Failed to fetch AQI:');
        res.status(503).json({ fallback: true });
    }
}