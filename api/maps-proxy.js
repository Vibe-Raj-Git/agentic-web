// api/maps-proxy.js
export default async function handler(req, res) {
    const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
    
    // Get the library parameters from the request
    const libraries = req.query.libraries || 'places,geometry';
    const callback = req.query.callback || 'initMap';
    
    const url = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_API_KEY}&callback=${callback}&libraries=${libraries}&loading=async`;
    
    try {
        const response = await fetch(url);
        const data = await response.text();
        
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Cache-Control', 's-maxage=3600');
        res.status(200).send(data);
    } catch (error) {
        console.error('Maps proxy error:', error);
        res.status(500).json({ error: 'Failed to load Google Maps' });
    }
}