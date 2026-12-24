import {loadMaps} from './maps-loader.js';
import {places} from './places.js';
import {getWeather,getAqi,classify} from './city-data.js';
function escapeLabel(value) {
    return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}

    let map, placeMarkers = [];
    let refreshInterval;
    let directionsService, directionsRenderer;
    let nearbyMarkers = [];

    // State management for buttons
    let activeButton = null;
    let defaultCenter = { lat: 22.7196, lng: 75.8577 };
    let defaultZoom = 12;
    let currentStreetView = null;
    let trafficLayer = null;

    let mapsState = 'loading';
    function updateMapsState(state) {
        mapsState = state;
        const status = document.getElementById('mapStatus');
        status.hidden = state === 'ready';
        status.dataset.state = state;
        if (state === 'unavailable') {
            status.textContent = 'Map unavailable. You can still browse and filter places, check local conditions or use the concierge. Reload to try the map again.';
        }
        for (const control of document.querySelectorAll('.action-btn')) {
            control.inert = state !== 'ready';
            control.setAttribute('aria-disabled', String(control.inert));
        }
    }

    function showError(msg) {
        const div = document.createElement('div');
        div.style.cssText = 'position:fixed;bottom:20px;right:20px;background:#ef4444;color:white;padding:10px 15px;border-radius:8px;z-index:2000;font-size:12px;';
        div.textContent = `⚠️ ${msg}`;
        document.body.appendChild(div);
        setTimeout(() => div.remove(), 5000);
    }

    function startAutoRefresh() {
        if (refreshInterval) clearInterval(refreshInterval);
        refreshInterval = setInterval(() => { fetchWeather(); fetchAQI(); }, 900000);
    }

    async function fetchWeather() {
        try {
            const d = await getWeather();
            if (!d.ok) return useFallbackWeather();
            document.getElementById('weatherObserved').textContent = d.observationTimeIST || 'Observation time unavailable';
            document.getElementById('tempValue').innerHTML = `${d.temp}°C`;
            document.getElementById('humidityValue').innerHTML = `${d.humidity}%`;
            document.getElementById('windValue').innerHTML = `${d.wind} km/h`;
        } catch(e) { useFallbackWeather(); }
    }
    function useFallbackWeather() {
        document.getElementById('weatherObserved').textContent = 'Observation unavailable';
        document.getElementById('tempValue').innerHTML = 'Unavailable';
        document.getElementById('humidityValue').innerHTML = 'Unavailable';
        document.getElementById('windValue').innerHTML = 'Unavailable';
    }

    async function fetchAQI() {
        const aqiEl = document.getElementById('aqiValue');
        try {
            const d = await getAqi();
            if (d.ok) {
                document.getElementById('aqiObserved').textContent = (d.stationName || 'Station unavailable') + ' | ' + (d.observationTimeIST || 'Observation time unavailable');
                const {category:cat,cls} = classify(d.aqi);
                aqiEl.innerHTML = `${d.aqi} <span style="font-size:0.8rem;">(${cat})</span>`;
                aqiEl.className = `stat-value ${cls}`;
            } else { useFallbackAQI(); }
        } catch(e) { useFallbackAQI(); }
    }
    function useFallbackAQI() {
        document.getElementById('aqiObserved').textContent = 'Observation unavailable';
        document.getElementById('aqiValue').innerHTML = 'Unavailable';
        document.getElementById('aqiValue').className = 'stat-value';
    }

    // Reset map to default view
    function resetToDefaultMap() {
        map.setCenter(defaultCenter);
        map.setZoom(defaultZoom);

        // Clear directions
        if (directionsRenderer) {
            directionsRenderer.setMap(null);
            directionsRenderer = new google.maps.DirectionsRenderer({ map: map });
        }

        // Exit street view
        if (currentStreetView) {
            map.setStreetView(null);
            currentStreetView = null;
        }

        // Clear nearby markers
        nearbyMarkers.forEach(marker => marker.setMap(null));
        nearbyMarkers = [];

        // Ensure traffic layer is on
        if (!trafficLayer) {
            trafficLayer = new google.maps.TrafficLayer();
            trafficLayer.setMap(map);
        }

        // Remove active button styling
        if (activeButton) {
            activeButton.classList.remove('active');
            activeButton = null;
        }
    }

    // Scroll to map function for mobile
    function scrollToMap() {
        const mapSide = document.querySelector('.map-side');
        if (mapSide) {
            // Small delay to ensure map has updated its position
            setTimeout(() => {
                mapSide.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 100);
        }
    }

        // Separate function to perform the nearby search - UPDATED FOR ATM ONLY
        function performNearbySearch(centerLocation) {
        if (typeof google === 'undefined' || !google.maps || !google.maps.places) {
            showError('⚠️ Google Maps Places library is still loading. Please wait.');
            return;
        }

        showError(`🔍 Searching for ATMs near your selected location...`);

        // Clear previous markers before new search
        nearbyMarkers.forEach(marker => marker.setMap(null));
        nearbyMarkers = [];

        const request = {
            location: centerLocation,
            radius: 2000,
            type: 'atm'  // Changed from 'types' array to single 'type' for better results
        };

        const service = new google.maps.places.PlacesService(map);
        service.nearbySearch(request, (results, status) => {
            if (status === 'OK' && results && results.length > 0) {
                const bounds = new google.maps.LatLngBounds();
                bounds.extend(centerLocation);

                let atmCount = 0;

                results.forEach(place => {
                    // Only process ATMs
                    if (place.types.includes('atm')) {
                        atmCount++;

                        const marker = new google.maps.Marker({
                            position: place.geometry.location,
                            map: map,
                            title: place.name,
                            icon: {
                                url: 'https://maps.google.com/mapfiles/ms/icons/green-dot.png',
                                scaledSize: new google.maps.Size(32, 32)
                            }
                        });
                        bounds.extend(place.geometry.location);

                        const infoWindow = new google.maps.InfoWindow({
                            content: `<div style="padding:10px; max-width:260px; color:#1a1a2e; background:white; border-radius:10px; box-shadow:0 2px 5px rgba(0,0,0,0.1);">
                                <strong style="color:#1a1a2e; font-size:15px;">${escapeLabel(place.name)}</strong><br>
                                🏧 <span style="color:#666; font-size:12px;">ATM</span><br>
                                📍 <span style="color:#333; font-size:13px;">${escapeLabel(place.vicinity || 'Address not available')}</span><br>
                                ⭐ <span style="color:#f5b042;">Rating: ${escapeLabel(place.rating || 'N/A')}</span>
                                ${place.opening_hours ? `<br>🕐 ${place.opening_hours.open_now ? 'Open now ✅' : 'Closed ❌'}` : ''}
                            </div>`
                        });
                        marker.addListener('click', () => infoWindow.open(map, marker));
                        nearbyMarkers.push(marker);
                    }
                });

                if (atmCount > 0) {
                    map.fitBounds(bounds);
                    showError(`✅ Found ${atmCount} ATM${atmCount !== 1 ? 's' : ''} near you! 🏧`);
                } else {
                    showError('⚠️ No ATMs found in this area. Try a different location.');
                }
            } else if (status === 'ZERO_RESULTS') {
                showError('⚠️ No ATMs found in this area. Try Vijay Nagar or Rajwada area.');
            } else {
                showError('This map service is unavailable. Try again later.');
            }
        });
    }

    // Helper function to get different colored markers for different place types
    function getMarkerIcon(types) {
        if (types.includes('atm')) {
            return 'https://maps.google.com/mapfiles/ms/icons/green-dot.png';  // Green for ATMs
        } else if (types.includes('hospital')) {
            return 'https://maps.google.com/mapfiles/ms/icons/red-dot.png';    // Red for Hospitals
        } else if (types.includes('pharmacy')) {
            return 'https://maps.google.com/mapfiles/ms/icons/purple-dot.png';  // Purple for Pharmacies
        }
        return 'https://maps.google.com/mapfiles/ms/icons/yellow-dot.png';
    }

    // Helper function to get emoji for category
    function getCategoryEmoji(types) {
        if (types.includes('atm')) return '🏧';
        if (types.includes('hospital')) return '🏥';
        if (types.includes('pharmacy')) return '💊';
        return '📍';
    }

    // Helper function to get category name
    function getCategoryName(types) {
        if (types.includes('atm')) return 'ATM';
        if (types.includes('hospital')) return 'Hospital';
        if (types.includes('pharmacy')) return 'Pharmacy';
        return 'Place';
    }

    function initMap() {
        const center = { lat: 22.7196, lng: 75.8577 };
        map = new google.maps.Map(document.getElementById('indoreMap'), {
            center: center,
            zoom: 12,
            mapTypeId: 'roadmap'  // // Change this to 'roadmap', 'satellite', 'hybrid', or 'terrain'
            // Note: Custom styles are removed because they don't work with satellite imagery
        });

        // Initialize traffic layer (still works on satellite)
        trafficLayer = new google.maps.TrafficLayer();
        trafficLayer.setMap(map);

        directionsService = new google.maps.DirectionsService();
        directionsRenderer = new google.maps.DirectionsRenderer({ map: map });

        addMarkers(document.querySelector('.filter-btn.active')?.dataset.category || 'all');


        // ========== BUTTON HANDLERS WITH TOGGLE FUNCTIONALITY ==========

        // My Location Button
        document.getElementById('locateMeBtn').onclick = () => {
            const btn = document.getElementById('locateMeBtn');

            // Scroll to map on mobile
            scrollToMap();

            if (activeButton === btn) {
                resetToDefaultMap();
                btn.classList.remove('active');
                activeButton = null;
                return;
            }

            resetToDefaultMap();
            btn.classList.add('active');
            activeButton = btn;

            if (navigator.geolocation) {
                navigator.geolocation.getCurrentPosition(p => {
                    map.setCenter({ lat: p.coords.latitude, lng: p.coords.longitude });
                    map.setZoom(15);
                    new google.maps.Marker({ position: { lat: p.coords.latitude, lng: p.coords.longitude }, map: map, title: 'You are here', icon: 'https://maps.google.com/mapfiles/ms/icons/blue-dot.png' });
                }, () => showError('Geolocation failed.'));
            } else showError('Not supported.');
        };

        // Nearby Search Button WITH POPUP
        document.getElementById('nearbySearchBtn').onclick = () => {
            const btn = document.getElementById('nearbySearchBtn');

            // Scroll to map on mobile
            scrollToMap();

            if (activeButton === btn) {
                resetToDefaultMap();
                btn.classList.remove('active');
                activeButton = null;
                return;
            }

            // Show the modal instead of directly searching
            showLocationModal();
        };

        // Function to show location choice modal
        function showLocationModal() {
            const modal = document.getElementById('locationModal');
            const preferredField = document.getElementById('preferredLocationField');
            const preferredRadio = document.getElementById('preferredLocationRadio');
            const currentRadio = document.getElementById('currentLocationRadio');

            // Reset to default (current location selected)
            currentRadio.checked = true;
            preferredField.style.display = 'none';
            document.getElementById('preferredLocationInput').value = '';

            modal.style.display = 'flex';

            // Show/hide preferred location field based on radio selection
            currentRadio.onchange = () => {
                preferredField.style.display = 'none';
            };
            preferredRadio.onchange = () => {
                preferredField.style.display = 'block';
                document.getElementById('preferredLocationInput').focus();
            };

            // Confirm button
            document.getElementById('confirmLocationBtn').onclick = () => {
                const choice = document.querySelector('input[name="locationChoice"]:checked').value;
                modal.style.display = 'none';

                if (choice === 'current') {
                    searchWithCurrentLocation();
                } else {
                    const preferredLocation = document.getElementById('preferredLocationInput').value.trim();
                    if (!preferredLocation) {
                        showError('⚠️ Please enter a preferred location name.');
                        modal.style.display = 'flex';
                        return;
                    }
                    searchWithPreferredLocation(preferredLocation);
                }
            };

            // Cancel button
            document.getElementById('cancelLocationBtn').onclick = () => {
                modal.style.display = 'none';
            };

            // Close modal when clicking outside
            modal.onclick = (e) => {
                if (e.target === modal) {
                    modal.style.display = 'none';
                }
            };
        }

        // Function to search with current location
        // Function to search with current location - FIXED
        function searchWithCurrentLocation() {
            const btn = document.getElementById('nearbySearchBtn');

            if (navigator.geolocation) {
                showError("📍 Getting your location... Please allow when prompted.");

                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        const userLat = position.coords.latitude;
                        const userLng = position.coords.longitude;
                        const userLocation = new google.maps.LatLng(userLat, userLng);

                        map.setCenter(userLocation);
                        map.setZoom(16);

                        const youAreHereMarker = new google.maps.Marker({
                            position: userLocation,
                            map: map,
                            title: "You are here",
                            icon: {
                                url: "https://maps.google.com/mapfiles/ms/icons/blue-dot.png",
                                scaledSize: new google.maps.Size(40, 40)
                            }
                        });
                        nearbyMarkers.push(youAreHereMarker);

                        performNearbySearch(userLocation);

                        // REMOVED resetToDefaultMap() from here - it was clearing markers!
                        btn.classList.add('active');
                        activeButton = btn;
                    },
                    (error) => {
                        let errorMsg = "";
                        switch(error.code) {
                            case error.PERMISSION_DENIED:
                                errorMsg = "❌ Location access denied. Please allow location or use 'Search in preferred location' option.";
                                break;
                            case error.POSITION_UNAVAILABLE:
                                errorMsg = "❌ Location unavailable. Please use 'Search in preferred location' option.";
                                break;
                            case error.TIMEOUT:
                                errorMsg = "❌ Location request timed out. Please try again or use preferred location.";
                                break;
                            default:
                                errorMsg = "❌ Could not get your location. Please use preferred location option.";
                        }
                        showError(errorMsg);
                        resetToDefaultMap();
                        btn.classList.remove('active');
                        activeButton = null;
                    }
                );
            } else {
                showError("⚠️ Your browser doesn't support location. Please use 'Search in preferred location' option.");
            }
        }

        // Function to search with preferred location - FIXED
        // Function to search with preferred location - FIXED
        function searchWithPreferredLocation(locationName) {
            const btn = document.getElementById('nearbySearchBtn');

            showError(`🔍 Searching for "${locationName}"...`);

            const geocoder = new google.maps.Geocoder();
            geocoder.geocode({ address: locationName + ", India" }, (results, status) => {
                if (status === 'OK' && results && results.length > 0) {
                    const location = results[0].geometry.location;

                    map.setCenter(location);
                    map.setZoom(16);

                    // Add marker for searched location
                    const locationMarker = new google.maps.Marker({
                        position: location,
                        map: map,
                        title: locationName,
                        icon: {
                            url: "https://maps.google.com/mapfiles/ms/icons/yellow-dot.png",
                            scaledSize: new google.maps.Size(40, 40)
                        }
                    });
                    nearbyMarkers.push(locationMarker);

                    // Perform nearby search at that location
                    performNearbySearch(location);

                    btn.classList.add('active');
                    activeButton = btn;
                } else {
                    showError(`❌ Could not find "${locationName}". Please try a different location name.`);
                }
            });
        }

        // Directions Button
        document.getElementById('directionsPanelBtn').onclick = () => {
            const btn = document.getElementById('directionsPanelBtn');

            // Scroll to map on mobile
            scrollToMap();

            if (activeButton === btn) {
                resetToDefaultMap();
                btn.classList.remove('active');
                activeButton = null;
                return;
            }

            resetToDefaultMap();
            btn.classList.add('active');
            activeButton = btn;

            const origin = prompt('Starting point (e.g., Rajwada Palace):', 'Rajwada Palace');
            if (!origin) {
                resetToDefaultMap();
                btn.classList.remove('active');
                activeButton = null;
                return;
            }
            const dest = prompt('Destination (e.g., Indore Airport):', 'Indore Airport');
            if (!dest) {
                resetToDefaultMap();
                btn.classList.remove('active');
                activeButton = null;
                return;
            }

            showError(`🔍 Finding directions from "${origin}" to "${dest}"...`);

            const geocoder = new google.maps.Geocoder();
            geocoder.geocode({ address: origin }, (originRes, originStatus) => {
                if (originStatus !== 'OK') {
                    showError('❌ Starting point not found.');
                    resetToDefaultMap();
                    btn.classList.remove('active');
                    activeButton = null;
                    return;
                }
                geocoder.geocode({ address: dest }, (destRes, destStatus) => {
                    if (destStatus !== 'OK') {
                        showError('❌ Destination not found.');
                        resetToDefaultMap();
                        btn.classList.remove('active');
                        activeButton = null;
                        return;
                    }
                    const request = {
                        origin: originRes[0].geometry.location,
                        destination: destRes[0].geometry.location,
                        travelMode: google.maps.TravelMode.DRIVING,
                        unitSystem: google.maps.UnitSystem.METRIC
                    };
                    directionsService.route(request, (result, status) => {
                        if (status === 'OK') {
                            directionsRenderer.setDirections(result);
                            const route = result.routes[0].legs[0];
                            showError(`✅ Route found! Distance: ${route.distance.text}, Duration: ${route.duration.text}`);
                            const bounds = new google.maps.LatLngBounds();
                            bounds.extend(originRes[0].geometry.location);
                            bounds.extend(destRes[0].geometry.location);
                            map.fitBounds(bounds);
                        } else {
                            showError('This map service is unavailable. Try again later.');
                            resetToDefaultMap();
                            btn.classList.remove('active');
                            activeButton = null;
                        }
                    });
                });
            });
        };

        // Street View Button WITH LOCATION CHOICE
        document.getElementById('streetViewBtn').onclick = () => {
            const btn = document.getElementById('streetViewBtn');

            // Scroll to map on mobile
            scrollToMap();

            if (activeButton === btn) {
                resetToDefaultMap();
                btn.classList.remove('active');
                activeButton = null;
                return;
            }

            // Show location modal for Street View
            showStreetViewModal();
        };

        // Function to show Street View location modal
        function showStreetViewModal() {
            const modal = document.getElementById('streetViewModel');
            const preferredField = document.getElementById('streetViewPreferredField');
            const preferredRadio = document.getElementById('streetViewPreferredRadio');
            const currentRadio = document.getElementById('streetViewCurrentRadio');

            // Reset to default (current location selected)
            if (currentRadio) currentRadio.checked = true;
            if (preferredField) preferredField.style.display = 'none';
            if (document.getElementById('streetViewPreferredInput')) {
                document.getElementById('streetViewPreferredInput').value = '';
            }

            modal.style.display = 'flex';

            // Show/hide preferred location field based on radio selection
            if (currentRadio) {
                currentRadio.onchange = () => {
                    if (preferredField) preferredField.style.display = 'none';
                };
            }
            if (preferredRadio) {
                preferredRadio.onchange = () => {
                    if (preferredField) preferredField.style.display = 'block';
                    if (document.getElementById('streetViewPreferredInput')) {
                        document.getElementById('streetViewPreferredInput').focus();
                    }
                };
            }

            // Confirm button
            document.getElementById('confirmStreetViewBtn').onclick = () => {
                const choice = document.querySelector('input[name="streetViewChoice"]:checked').value;
                modal.style.display = 'none';

                if (choice === 'current') {
                    streetViewWithCurrentLocation();
                } else {
                    const preferredLocation = document.getElementById('streetViewPreferredInput').value.trim();
                    if (!preferredLocation) {
                        showError('⚠️ Please enter a preferred location name.');
                        modal.style.display = 'flex';
                        return;
                    }
                    streetViewWithPreferredLocation(preferredLocation);
                }
            };

            // Cancel button
            document.getElementById('cancelStreetViewBtn').onclick = () => {
                modal.style.display = 'none';
            };

            // Close modal when clicking outside
            modal.onclick = (e) => {
                if (e.target === modal) {
                    modal.style.display = 'none';
                }
            };
        }

        // Street View with current location - FIXED
        function streetViewWithCurrentLocation() {
            const btn = document.getElementById('streetViewBtn');

            if (navigator.geolocation) {
                showError("📍 Getting your location for Street View...");

                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        const userLat = position.coords.latitude;
                        const userLng = position.coords.longitude;
                        const userLocation = { lat: userLat, lng: userLng };

                        // Center map at user's location first
                        map.setCenter(userLocation);
                        map.setZoom(16);

                        // Activate Street View at user's location
                        currentStreetView = new google.maps.StreetViewPanorama(
                            document.getElementById('indoreMap'),
                            {
                                position: userLocation,
                                pov: { heading: 34, pitch: 10 }
                            }
                        );
                        map.setStreetView(currentStreetView);

                        // Update UI - DO NOT call resetToDefaultMap here!
                        btn.classList.add('active');
                        activeButton = btn;

                        showError("📍 Street View activated at your location! Drag to look around.");
                    },
                    (error) => {
                        let errorMsg = "";
                        switch(error.code) {
                            case error.PERMISSION_DENIED:
                                errorMsg = "❌ Location access denied. Please use 'Search in preferred location' option.";
                                break;
                            case error.POSITION_UNAVAILABLE:
                                errorMsg = "❌ Location unavailable. Please use 'Search in preferred location' option.";
                                break;
                            default:
                                errorMsg = "❌ Could not get your location. Please use preferred location option.";
                        }
                        showError(errorMsg);
                        resetToDefaultMap();
                        btn.classList.remove('active');
                        activeButton = null;
                    }
                );
            } else {
                showError("⚠️ Your browser doesn't support location. Please use 'Search in preferred location' option.");
            }
        }

        // Street View with preferred location - FIXED
        function streetViewWithPreferredLocation(locationName) {
            const btn = document.getElementById('streetViewBtn');

            showError(`🔍 Finding Street View for "${locationName}"...`);

            const geocoder = new google.maps.Geocoder();
            geocoder.geocode({ address: locationName + ", India" }, (results, status) => {
                if (status === 'OK' && results && results.length > 0) {
                    const location = results[0].geometry.location;

                    // Center map at the location
                    map.setCenter(location);
                    map.setZoom(16);

                    // Activate Street View at the searched location
                    currentStreetView = new google.maps.StreetViewPanorama(
                        document.getElementById('indoreMap'),
                        {
                            position: location,
                            pov: { heading: 34, pitch: 10 }
                        }
                    );
                    map.setStreetView(currentStreetView);

                    // Update UI - DO NOT call resetToDefaultMap here!
                    btn.classList.add('active');
                    activeButton = btn;

                    showError(`📍 Street View activated at "${locationName}"! Drag to look around.`);
                } else {
                    showError(`❌ Could not find "${locationName}". Please try a different location name.`);
                    resetToDefaultMap();
                    btn.classList.remove('active');
                    activeButton = null;
                }
            });
        }
        return map;
    }
    function blinkListItem(name) {
        document.querySelectorAll('#placesList li').forEach(item => {
            if (item.querySelector('.place-name')?.textContent === name) {
                item.classList.remove('blink-effect'); void item.offsetWidth; item.classList.add('blink-effect');
                item.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        });
    }

    function addMarkers(category) {
        placeMarkers.forEach(m => m.setMap(null));
        placeMarkers = [];
        const filtered = category === 'all' ? places : places.filter(p => p.category === category);
        filtered.forEach(place => {
            let color = '#FFD966';
            if (place.category === 'restaurant') color = '#f59e0b';
            else if (place.category === 'tourist') color = '#ef4444';
            else if (place.category === 'hospital') color = '#ec489a';
            else if (place.category === 'education') color = '#8b5cf6';
            else if (place.category === 'shopping') color = '#06b6d4';
            else if (place.category === 'transit') color = '#3b82f6';
            else if (place.category === 'smartcity') color = '#10b981';
            else if (place.category === 'IT') color = '#a855f7';  // Purple for IT parks
            else if (place.category === 'hotel') color = '#14b8a6';  // Teal for hotels
            const marker = new google.maps.Marker({
                position: { lat: place.lat, lng: place.lng }, map: map, title: place.name,
                icon: { path: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z', fillColor: color, fillOpacity: 0.9, strokeColor: 'white', strokeWeight: 2, scale: 1.5, anchor: new google.maps.Point(12, 24), labelOrigin: new google.maps.Point(12, 11) },
                label: { text: place.icon, color: 'white', fontSize: '12px' }
            });
            const info = new google.maps.InfoWindow({ content: `<div style="padding:8px;color:#1a1a2e;background:white;border-radius:8px;"><strong>${place.icon} ${place.name}</strong><br>📍 ${place.address}<br>🏷️ ${place.category}<br><a href="https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}" target="_blank" style="color:#f5b042;">🧭 Directions</a></div>` });
            marker.addListener('click', () => { info.open(map, marker); blinkListItem(place.name); });
            placeMarkers.push(marker);
        });
    }

    function renderPlacesList(category) {
        const container = document.getElementById('placesList');
        const filtered = category === 'all' ? places : places.filter(p => p.category === category);
        container.innerHTML = '';
        filtered.forEach(place => {
            const li = document.createElement('li');
            li.innerHTML = `<span class="place-icon">${place.icon}</span><span class="place-name">${place.name}</span><span class="place-category">${place.category}</span>`;
            li.onclick = () => {
                if (mapReady()) showPlace(place.id);
                else showError(place.name + ' - ' + place.address);
            };
            container.appendChild(li);
        });
    }

    function setupFilters() {
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                renderPlacesList(btn.dataset.category);
                if (mapsState === 'ready') addMarkers(btn.dataset.category);
            });
        });
    }

export const mapReady = () => mapsState === 'ready' && Boolean(map && placeMarkers.length);
if (typeof document !== 'undefined') {
    setupFilters();
    renderPlacesList('all');
    fetchWeather();
    fetchAQI();
    startAutoRefresh();
    loadMaps(initMap, updateMapsState);
}
export function showPlace(id) {
    const place = places.find(p=>p.id===id);
    if (!place || !mapReady()) return {ok:false,reason:'Place or map unavailable.'};
    const marker = () => placeMarkers.find(m=>m.getTitle()===place.name);
    if (!marker()) document.querySelector('.filter-btn[data-category="all"]').click();
    const m = marker();
    if (!m) return {ok:false,reason:'Marker unavailable.'};
    map.getStreetView?.()?.setVisible(false);
    map.setCenter({lat:place.lat,lng:place.lng});
    map.setZoom(16);
    google.maps.event.trigger(m,'click');
    document.querySelector('.map-side')?.scrollIntoView({behavior:'smooth',block:'start'});
    return {ok:true,placeId:id,name:place.name,displayed:true};
}
