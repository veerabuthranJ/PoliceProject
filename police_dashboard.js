// police_dashboard.js

// Firebase configuration (YOUR CORRECT API KEY HERE - Must match ALL other JS files)
const firebaseConfig = {
    apiKey: "AIzaSyAN48vLoNi6rkFQmdQZt1KWcXv_4aPeLHs", // This should be your correct, unified API key
    authDomain: "policedata-6ecd9.firebaseapp.com",
    projectId: "policedata-6ecd9",
    storageBucket: "policedata-6ecd9.firebasestorage.app",
    messagingSenderId: "666682289060",
    appId: "1:666682289060:web:38e46024579bcb138aaf31"
};

// Initialize Firebase
const app = firebase.initializeApp(firebaseConfig);
const auth = app.auth();
const db = app.firestore();

// DOM Elements
const loadingScreen = document.getElementById('loadingScreen');
const authSection = document.getElementById('authSection');
const dashboardContent = document.getElementById('dashboardContent');
const authMessage = document.getElementById('authMessage');

const policeLoginForm = document.getElementById('policeLoginForm');
const policeEmailInput = document.getElementById('policeEmail');
const policePasswordInput = document.getElementById('policePassword');
const loginBtn = document.getElementById('loginBtn');

const loggedInEmailSpan = document.getElementById('loggedInEmail');
const logoutBtn = document.getElementById('logoutBtn');
const urgentCasesList = document.getElementById('urgentCasesList');
const currentAssignmentCaseIdSpan = document.getElementById('currentAssignmentCaseId');
const trackingStatusSpan = document.getElementById('trackingStatus');
const startTrackingBtn = document.getElementById('startTrackingBtn');
const stopTrackingBtn = document.getElementById('stopTrackingBtn');

let map; // Google Map object for police view
let policeMapMarker; // Marker for police's own location
let locationWatcherId; // To store the ID of watchPosition for clearing
let assignedCaseId = null; // Stores the ID of the case currently being handled

// --- Utility Functions ---
function showAuthMessage(msg, type = 'success') {
    authMessage.textContent = msg;
    authMessage.className = `message-area ${type}`;
    authMessage.style.display = 'block';
}

function hideAuthMessage() {
    authMessage.style.display = 'none';
    authMessage.textContent = '';
    authMessage.className = 'message-area';
}

function updateTrackingControls() {
    if (assignedCaseId) {
        startTrackingBtn.style.display = 'inline-block';
        stopTrackingBtn.style.display = 'inline-block';
        currentAssignmentCaseIdSpan.textContent = assignedCaseId;
        if (locationWatcherId) {
            trackingStatusSpan.textContent = 'Active (Sending updates)';
            startTrackingBtn.disabled = true;
            stopTrackingBtn.disabled = false;
        } else {
            trackingStatusSpan.textContent = 'Ready to track';
            startTrackingBtn.disabled = false;
            stopTrackingBtn.disabled = true;
        }
    } else {
        startTrackingBtn.style.display = 'none';
        stopTrackingBtn.style.display = 'none';
        currentAssignmentCaseIdSpan.textContent = 'None';
        trackingStatusSpan.textContent = 'No assignment';
        if (locationWatcherId) { // If somehow tracking without assignment, stop it
            navigator.geolocation.clearWatch(locationWatcherId);
            locationWatcherId = null;
        }
    }
}

// --- Google Map Initialization for Police ---
// This function is called by the Google Maps API script automatically when loaded
window.initPoliceMap = function() {
    const defaultCenter = { lat: 13.0827, lng: 80.2707 }; // Chennai, India
    map = new google.maps.Map(document.getElementById('policeMap'), {
        zoom: 12,
        center: defaultCenter,
        mapTypeId: 'roadmap'
    });

    policeMapMarker = new google.maps.Marker({
        position: defaultCenter, // Initial position
        map: map,
        title: 'My Location',
        icon: {
            url: "http://maps.google.com/mapfiles/ms/icons/red-dot.png" // Standard red dot for police
        }
    });
};

// --- Authentication Logic ---
auth.onAuthStateChanged((user) => {
    if (user) {
        // User is logged in
        loadingScreen.style.display = 'none';
        authSection.style.display = 'none';
        dashboardContent.style.display = 'flex'; // Use flex for layout
        loggedInEmailSpan.textContent = user.email;
        console.log('Police user logged in:', user.email);

        // Start listening for urgent cases
        listenForUrgentCases();
        updateTrackingControls();

    } else {
        // No user logged in, show login form
        loadingScreen.style.display = 'none';
        authSection.style.display = 'flex'; // Use flex for centering
        dashboardContent.style.display = 'none';
        console.log('No police user logged in. Showing login form.');
    }
});

policeLoginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAuthMessage();
    const email = policeEmailInput.value;
    const password = policePasswordInput.value;

    loginBtn.disabled = true;
    loginBtn.textContent = 'Logging in...';

    try {
        await auth.signInWithEmailAndPassword(email, password);
        // onAuthStateChanged will handle redirection/display
    } catch (error) {
        console.error('Login Error:', error);
        showAuthMessage(`Login Failed: ${error.message}`, 'error');
        loginBtn.disabled = false;
        loginBtn.textContent = 'Login';
    }
});

logoutBtn.addEventListener('click', async () => {
    try {
        await auth.signOut();
        // onAuthStateChanged will handle redirection/display
    } catch (error) {
        console.error('Logout Error:', error);
        alert('Failed to log out.');
    }
});

// --- Case Management Logic ---
function listenForUrgentCases() {
    // Listen for cases that are 'New' and 'isUrgent'
    db.collection('cases')
      .where('isUrgent', '==', true)
      .where('caseStatus', '==', 'New')
      .orderBy('timestamp', 'desc') // Order by latest
      .onSnapshot((snapshot) => {
          urgentCasesList.innerHTML = ''; // Clear previous list
          let caseFound = false;

          snapshot.forEach(doc => {
              const caseData = doc.data();
              const caseId = doc.id;

              // Only display cases not yet assigned
              if (!caseData.assignedPoliceId) {
                  caseFound = true;
                  const caseItem = document.createElement('div');
                  caseItem.className = 'case-item';
                  caseItem.innerHTML = `
                      <p><strong>Case ID:</strong> ${caseId}</p>
                      <p><strong>Description:</strong> ${caseData.description}</p>
                      <p><strong>User Phone:</strong> ${caseData.phoneNumber}</p>
                      ${caseData.location && caseData.location.latitude && caseData.location.longitude ?
                        `<p><strong>Location:</strong> Lat: ${caseData.location.latitude.toFixed(4)}, Lng: ${caseData.location.longitude.toFixed(4)}</p>
                         <button class="view-on-map-btn" data-lat="${caseData.location.latitude}" data-lng="${caseData.location.longitude}">View on Map</button>` :
                        '<p>No specific location provided.</p>'}
                      <button class="accept-btn" data-case-id="${caseId}">Accept & En Route</button>
                  `;
                  urgentCasesList.appendChild(caseItem);

                  const acceptBtn = caseItem.querySelector('.accept-btn');
                  if (acceptBtn) { // Ensure button exists before adding listener
                      acceptBtn.addEventListener('click', () => acceptCase(caseId));
                  }

                  const viewOnMapBtn = caseItem.querySelector('.view-on-map-btn');
                  if (viewOnMapBtn && map) { // Ensure button and map exist
                      viewOnMapBtn.addEventListener('click', () => {
                          const lat = parseFloat(viewOnMapBtn.dataset.lat);
                          const lng = parseFloat(viewOnMapBtn.dataset.lng);
                          map.setCenter({ lat, lng });
                          map.setZoom(16); // Zoom closer
                          // Optionally add a temporary marker for the user's location on the police map
                          new google.maps.Marker({
                              position: { lat, lng },
                              map: map,
                              title: 'User Reported Location',
                              icon: { url: "http://maps.google.com/mapfiles/ms/icons/blue-dot.png" }
                          });
                      });
                  }
              }
          });

          if (!caseFound) {
              urgentCasesList.innerHTML = '<p class="no-cases">No new urgent cases currently.</p>';
          }
      }, (error) => {
          console.error("Error listening for urgent cases:", error);
          urgentCasesList.innerHTML = '<p class="error-message">Error loading cases.</p>';
      });
}

async function acceptCase(caseId) {
    if (assignedCaseId) {
        alert('You already have an active assignment. Please complete it first.');
        return;
    }

    // Disable all accept buttons
    document.querySelectorAll('.accept-btn').forEach(btn => btn.disabled = true);

    assignedCaseId = caseId;
    currentAssignmentCaseIdSpan.textContent = assignedCaseId;

    try {
        const policeUserId = auth.currentUser.uid;
        // Update case status in Firestore
        await db.collection('cases').doc(caseId).update({
            caseStatus: 'En Route',
            assignedPoliceId: policeUserId, // Assign current police officer UID
            policeTracking: { // Initialize police tracking data
                currentLocation: null, // Will be updated by watchPosition
                status: 'En Route',
                policeId: policeUserId, // Use UID as police ID for tracking
                lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
            }
        });

        alert(`Case ${caseId} accepted! Starting location tracking.`);
        startLocationTracking(caseId); // Start tracking immediately
        updateTrackingControls();
        listenForUrgentCases(); // Refresh list to remove accepted case

    } catch (error) {
        console.error('Error accepting case:', error);
        alert(`Failed to accept case: ${error.message}`);
        assignedCaseId = null; // Reset assignment on failure
        updateTrackingControls();
        document.querySelectorAll('.accept-btn').forEach(btn => btn.disabled = false); // Re-enable buttons
    }
}

// --- Location Tracking Logic ---
function startLocationTracking(caseIdToTrack) {
    if (locationWatcherId) {
        console.log('Location tracking already active.');
        return;
    }

    if (!navigator.geolocation) {
        alert('Geolocation is not supported by this device. Cannot track location.');
        return;
    }

    trackingStatusSpan.textContent = 'Starting...';
    startTrackingBtn.disabled = true;
    stopTrackingBtn.disabled = true;

    locationWatcherId = navigator.geolocation.watchPosition(
        async (position) => {
            const { latitude, longitude, accuracy } = position.coords;
            const currentLocation = { latitude, longitude, accuracy, timestamp: position.timestamp };
            
            // Update police's own map marker
            if (policeMapMarker) {
                policeMapMarker.setPosition({ lat: latitude, lng: longitude });
                map.setCenter({ lat: latitude, lng: longitude });
                map.setZoom(16); // Keep a good zoom level when tracking
            }

            trackingStatusSpan.textContent = 'Active (Sending updates)';

            // Update Firestore with police's current location in the assigned case
            try {
                await db.collection('cases').doc(caseIdToTrack).update({
                    'policeTracking.currentLocation': currentLocation,
                    'policeTracking.lastUpdated': firebase.firestore.FieldValue.serverTimestamp(),
                    'policeTracking.status': 'En Route'
                });
                console.log(`Location updated for case ${caseIdToTrack}: ${latitude}, ${longitude}`);
            } catch (error) {
                console.error('Error updating police location in Firestore:', error);
                trackingStatusSpan.textContent = 'Error updating location';
            }
        },
        (error) => {
            let errorMessage = 'Geolocation error: ';
            switch(error.code) {
                case error.PERMISSION_DENIED:
                    errorMessage += 'Permission denied. Please allow location access.';
                    break;
                case error.POSITION_UNAVAILABLE:
                    errorMessage += 'Location information unavailable.';
                    break;
                case error.TIMEOUT:
                    errorMessage += 'Request timed out.';
                    break;
                default:
                    errorMessage += error.message;
            }
            console.error(errorMessage);
            trackingStatusSpan.textContent = `Error: ${errorMessage}`;
            stopLocationTracking(); // Stop tracking on error
        },
        {
            enableHighAccuracy: true,
            maximumAge: 0, // No caching of location
            timeout: 15000 // 15 seconds
        }
    );
    console.log('Location tracking started. Watch ID:', locationWatcherId);
    updateTrackingControls();
}

function stopLocationTracking() {
    if (locationWatcherId) {
        navigator.geolocation.clearWatch(locationWatcherId);
        locationWatcherId = null;
        console.log('Location tracking stopped.');
    }
    trackingStatusSpan.textContent = 'Stopped';
    updateTrackingControls(); // Update UI controls

    // Option: Update case status to "Arrived" or "Closed" in Firestore
    if (assignedCaseId) {
        db.collection('cases').doc(assignedCaseId).update({
            caseStatus: 'Arrived', // Or 'Closed'
            'policeTracking.status': 'Arrived',
            'policeTracking.lastUpdated': firebase.firestore.FieldValue.serverTimestamp()
        }).then(() => {
            console.log(`Case ${assignedCaseId} status updated to Arrived.`);
            assignedCaseId = null; // Clear assignment only after successful update
            updateTrackingControls(); // Final UI update
            // Re-enable all accept buttons (if any were present)
            document.querySelectorAll('.accept-btn').forEach(btn => btn.disabled = false);
        }).catch(error => {
            console.error('Error updating case status to Arrived:', error);
            alert('Failed to update case status on stop tracking.');
        });
    }
}