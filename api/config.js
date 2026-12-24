export default function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ mapsConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY) });
}
