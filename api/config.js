// Public browser configuration. Never forward the environment or request parameters.
export default function handler(req, res) {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return res.status(405).end();
    }
    const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
    const valid = /^AIza[\w-]{35}$/.test(key || '') &&
        ![process.env.WEATHERAPI_KEY, process.env.AQI_API_TOKEN].some(secret => secret?.trim() === key);
    return res.status(200).json({mapsBrowserKey: valid ? key : null});
}
