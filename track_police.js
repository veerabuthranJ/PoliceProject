// track_police.js

// Firebase configuration (YOUR CORRECT API KEY HERE - Must match ALL other JS files)
const firebaseConfig = {
    apiKey: "AIzaSyAN48vLoNi6rkFQmdQZt1KWcXv_4aPeLHs", // This is now unified
    authDomain: "policedata-6ecd9.firebaseapp.com",
    projectId: "policedata-6ecd9",
    storageBucket: "policedata-6ecd9.firebasestorage.app",
    messagingSenderId: "666682289060",
    appId: "1:666682289060:web:38e46024579bcb138aaf31"
};

// Initialize Firebase
const app = firebase.initializeApp(firebaseConfig);
const db = app.firestore();
const auth = app.auth();

// DOM Elements
const loadingScreen = document.getElementById('loadingScreen');
const appContent = document.getElementById('appContent');
const logoutBtn = document.getElementById('logoutBtn');
const statusMessage = document.getElementById('statusMessage');
const caseIdDisplay = document.getElementById('caseIdDisplay');
const caseStatusDisplay = document.getElementById('caseStatusDisplay');
const descriptionDisplay = document.getElementById('descriptionDisplay');
const assignedOfficerDisplay = document.getElementById('assignedOfficerDisplay'); // NEW
const etaDisplay = document.getElementById('etaDisplay'); // NEW

let map;
let userMarker;
let policeMarker; // This will track the police's position

let currentCaseId = null;

// --- Utility Functions ---
function showStatusMessage(msg, type = 'success') {
    statusMessage.textContent = msg;
    statusMessage.className = `message-area ${type}`;
    statusMessage.style.display = 'block';
}

function hideStatusMessage() {
    statusMessage.style.display = 'none';
    statusMessage.textContent = '';
    statusMessage.className = 'message-area';
}

// --- Initialize Google Map ---
// This function is called by the Google Maps API script automatically when loaded
window.initMap = async function() {
    console.log("Google Maps API loaded. Initializing map.");

    // Extract caseId from URL
    const urlParams = new URLSearchParams(window.location.search);
    currentCaseId = urlParams.get('caseId');

    if (!currentCaseId) {
        showStatusMessage('Error: Case ID not found in URL. Please submit an urgent case first.', 'error');
        loadingScreen.style.display = 'none';
        appContent.style.display = 'block'; // Show app content even on error
        return;
    }

    caseIdDisplay.textContent = currentCaseId;
    hideStatusMessage(); // Clear any previous messages

    // Default map center (e.g., a central location, will be updated by user location)
    const defaultCenter = { lat: 13.0827, lng: 80.2707 }; // Chennai, India coordinates

    map = new google.maps.Map(document.getElementById('map'), {
        zoom: 12,
        center: defaultCenter,
        mapTypeId: 'roadmap'
    });

    // --- Fetch Case Details and User Location, and set up listener for Police Location ---
    try {
        // Set up real-time listener for the specific case document
        // This listener will fetch the case details initially AND update whenever they change
        db.collection('cases').doc(currentCaseId).onSnapshot((doc) => {
            const caseData = doc.data();

            if (!doc.exists || !caseData) {
                showStatusMessage('Case not found or deleted.', 'error');
                return;
            }

            console.log("Real-time Case Data:", caseData);

            descriptionDisplay.textContent = caseData.description || 'N/A';
            caseStatusDisplay.textContent = caseData.caseStatus || 'New';

            // Display User's Reported Location (only once or update if needed)
            if (caseData.location && caseData.location.latitude && caseData.location.longitude) {
                const userLatLng = { lat: caseData.location.latitude, lng: caseData.location.longitude };
                if (!userMarker) { // Create marker only if it doesn't exist
                    userMarker = new google.maps.Marker({
                        position: userLatLng,
                        map: map,
                        title: 'Your Location (Reported)',
                        icon: {
                            url: "http://maps.google.com/mapfiles/ms/icons/blue-dot.png" // Blue dot for user
                        }
                    });
                    // Only center and zoom initially or if the map is not yet focused
                    if (!map.getCenter() || map.getZoom() < 10) {
                         map.setCenter(userLatLng);
                         map.setZoom(15);
                    }
                    showStatusMessage('Your reported location is marked on the map.', 'success');
                } else {
                    userMarker.setPosition(userLatLng); // Update position if it changes (less common for reported)
                }
            } else {
                showStatusMessage('No specific location data available for this case.', 'error');
            }

            // Update assigned officer and ETA
            if (caseData.assignedPoliceName) {
                assignedOfficerDisplay.textContent = caseData.assignedPoliceName;
            } else if (caseData.assignedPoliceId) {
                assignedOfficerDisplay.textContent = `Assigned (ID: ${caseData.assignedPoliceId.substring(0, 6)}...)`; // Show truncated ID
            } else {
                assignedOfficerDisplay.textContent = 'Pending Assignment';
            }


            // Display Police Tracking Location
            if (caseData.policeTracking && caseData.policeTracking.currentLocation) {
                const policeLatLng = {
                    lat: caseData.policeTracking.currentLocation.latitude,
                    lng: caseData.policeTracking.currentLocation.longitude
                };

                caseStatusDisplay.textContent = caseData.policeTracking.status || 'En Route'; // Update status from police

                if (!policeMarker) {
                    policeMarker = new google.maps.Marker({
                        position: policeLatLng,
                        map: map,
                        title: 'Police Unit',
                        icon: {
                            url: "http://maps.google.com/mapfiles/ms/icons/red-dot.png" // Red dot for police
                        }
                    });
                    showStatusMessage('Police unit is en route! Tracking live.', 'success');
                } else {
                    policeMarker.setPosition(policeLatLng); // Move existing marker
                    showStatusMessage('Police unit location updated.', 'success');
                }
                map.setCenter(policeLatLng); // Continuously center map on police for active tracking
                map.setZoom(15); // Keep a good zoom level for tracking

                // Calculate a simple ETA
                if (caseData.location && caseData.location.latitude && caseData.location.longitude) {
                    const userLat = caseData.location.latitude;
                    const userLng = caseData.location.longitude;
                    const policeLat = caseData.policeTracking.currentLocation.latitude;
                    const policeLng = caseData.policeTracking.currentLocation.longitude;

                    const distanceKm = calculateHaversineDistance(userLat, userLng, policeLat, policeLng);
                    const averageSpeedKmH = 20; // Assume police vehicle average speed in km/h
                    const etaMinutes = (distanceKm / averageSpeedKmH) * 60; // ETA in minutes

                    if (etaMinutes < 0.5) { // Very close, less than 30 seconds
                        etaDisplay.textContent = 'Arriving now!';
                    } else if (etaMinutes < 1) {
                        etaDisplay.textContent = 'Less than 1 minute';
                    } else if (etaMinutes < 5) {
                        etaDisplay.textContent = `${Math.ceil(etaMinutes)} minutes (very close!)`;
                    } else if (etaMinutes < 60) {
                        etaDisplay.textContent = `${Math.round(etaMinutes)} minutes`;
                    } else {
                        const hours = Math.floor(etaMinutes / 60);
                        const mins = Math.round(etaMinutes % 60);
                        etaDisplay.textContent = `${hours}h ${mins}m`;
                    }
                } else {
                    etaDisplay.textContent = 'Location needed for ETA';
                }

            } else {
                // If no police tracking data, show a waiting message (unless case is closed)
                if (caseData.caseStatus === 'New' || caseData.caseStatus === 'Assigned') {
                   showStatusMessage('Waiting for a police unit to accept and start tracking...', 'success');
                   if (policeMarker) { // Remove marker if police stopped tracking
                       policeMarker.setMap(null);
                       policeMarker = null;
                   }
                   etaDisplay.textContent = 'Waiting for police assignment...'; // Reset ETA
                } else if (caseData.caseStatus === 'Arrived' || caseData.caseStatus === 'Closed') {
                    showStatusMessage(`Case Status: ${caseData.caseStatus}. Tracking concluded.`, 'success');
                    if (policeMarker) { // Remove marker if police stopped tracking
                       policeMarker.setMap(null);
                       policeMarker = null;
                   }
                   etaDisplay.textContent = 'Tracking concluded.';
                }
                assignedOfficerDisplay.textContent = 'Pending Assignment'; // Reset officer info
            }

        }, (error) => {
            console.error("Error listening to case updates:", error);
            showStatusMessage(`Error tracking case: ${error.message}`, 'error');
        });

    } catch (error) {
        console.error('Error in initMap function:', error);
        showStatusMessage(`An unexpected error occurred: ${error.message}`, 'error');
    } finally {
        // Hide loading screen and show app content once map and listener are set up
        loadingScreen.style.display = 'none';
        appContent.style.display = 'block';
    }
};

// --- Add this Haversine Distance function (for ETA calculation) ---
function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radius of Earth in kilometers

    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;

    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c; // Distance in kilometers
    return distance;
}

// --- Authentication Check and Logout (similar to index.js) ---
auth.onAuthStateChanged((user) => {
    if (!user) {
        console.log('No user logged in. Redirecting to authentication page.');
        window.location.href = 'auth.html';
        return;
    }
});

logoutBtn.addEventListener('click', async () => {
    try {
        await auth.signOut();
        console.log('User logged out.');
        window.location.href = 'auth.html';
    } catch (error) {
        console.error('Error logging out:', error);
        alert('Failed to log out. Please try again.');
    }
});