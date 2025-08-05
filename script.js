// script.js (Your main application logic)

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
const storage = app.storage();
const auth = app.auth();

// DOM elements for loading screen and content
const loadingScreen = document.getElementById('loadingScreen');
const appContent = document.getElementById('appContent');

// --- Central Authentication Check ---
auth.onAuthStateChanged((user) => {
    if (!user) {
        console.log('No user logged in. Redirecting to authentication page.');
        window.location.href = 'auth.html';
        return;
    } else {
        console.log('User logged in:', user.phoneNumber);

        loadingScreen.style.display = 'none';
        appContent.style.display = 'block';

        const registrationForm = document.getElementById('registrationForm');
        const submitBtn = document.getElementById('submitBtn');
        const messageDisplay = document.getElementById('messageDisplay');
        const logoutBtn = document.getElementById('logoutBtn');
        const descriptionInput = document.getElementById('description');

        const phoneNumberInput = document.getElementById('phoneNumber');
        if (phoneNumberInput) {
            phoneNumberInput.value = user.phoneNumber || '';
            phoneNumberInput.readOnly = true;
        }

        function showMessage(msg, type = 'success') {
            messageDisplay.textContent = msg;
            messageDisplay.className = `message-area ${type}`;
            messageDisplay.style.display = 'block';
        }

        function hideMessage() {
            messageDisplay.style.display = 'none';
            messageDisplay.textContent = '';
            messageDisplay.className = 'message-area';
        }

        logoutBtn.addEventListener('click', async () => {
            try {
                await auth.signOut();
                console.log('User logged out.');
                window.location.href = 'auth.html';
            } catch (error) {
                console.error('Error logging out:', error);
                showMessage('Failed to log out. Please try again.', 'error');
                setTimeout(hideMessage, 5000);
            }
        });

        function getUserLocation() {
            return new Promise((resolve, reject) => {
                if (!navigator.geolocation) {
                    reject(new Error('Geolocation is not supported by your browser.'));
                    return;
                }

                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        resolve({
                            latitude: position.coords.latitude,
                            longitude: position.coords.longitude,
                            accuracy: position.coords.accuracy,
                            timestamp: position.timestamp
                        });
                    },
                    (error) => {
                        let errorMessage = 'Unable to retrieve your location.';
                        switch(error.code) {
                            case error.PERMISSION_DENIED:
                                errorMessage = 'Location access denied by the user.';
                                break;
                            case error.POSITION_UNAVAILABLE:
                                errorMessage = 'Location information is unavailable.';
                                break;
                            case error.TIMEOUT:
                                errorMessage = 'The request to get user location timed out.';
                                break;
                            default: // Generic error
                                errorMessage += error.message;
                        }
                        console.error('Geolocation Error:', errorMessage, error);
                        reject(new Error(errorMessage));
                    },
                    {
                        enableHighAccuracy: true,
                        timeout: 10000,
                        maximumAge: 0
                    }
                );
            });
        }

        registrationForm.addEventListener('submit', async function(event) {
            event.preventDefault();
            hideMessage();

            const username = document.getElementById('username').value;
            const phoneNumber = document.getElementById('phoneNumber').value;
            const userPhotoFile = document.getElementById('userPhoto').files[0];
            const documentIdFile = document.getElementById('documentId').files[0];
            const description = descriptionInput.value.trim();

            console.log("Description from input:", `'${description}'`);

            if (!username || !phoneNumber || !userPhotoFile || !documentIdFile || !description) {
                showMessage('Please fill in all required fields, including the description, and upload both files.', 'error');
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = 'Submitting...';
            console.log('Submission process started. Button disabled.');

            let isUrgent = false;
            let userLocation = null;

            const lowerCaseDescription = description.toLowerCase();
            console.log("Lowercase description for keyword check:", `'${lowerCaseDescription}'`);
            console.log("Does it include 'danger'?", lowerCaseDescription.includes('danger'));
            console.log("Does it include 'emergency'?", lowerCaseDescription.includes('emergency'));


            if (lowerCaseDescription.includes('danger') || lowerCaseDescription.includes('emergency')) {
                isUrgent = true;
                console.log("isUrgent flag set to TRUE.");

                console.log('Urgent keywords detected! Attempting to get location...');
                showMessage('Urgent keywords detected! Getting your location...', 'success');
                try {
                    userLocation = await getUserLocation();
                    console.log('Location obtained:', userLocation);
                    showMessage('Location obtained. Submitting case...', 'success');
                } catch (locationError) {
                    console.error('Could not get location:', locationError);
                    showMessage(`Warning: Could not get your location for urgent case (${locationError.message}). Submitting without location.`, 'error');
                }
            } else {
                console.log("isUrgent flag remains FALSE. No urgent keywords found.");
            }


            try {
                console.log('Starting file uploads...');
                const userPhotoRef = storage.ref().child(`user_photos/${Date.now()}_${userPhotoFile.name}`);
                const documentIdRef = storage.ref().child(`documents/${Date.now()}_${documentIdFile.name}`);

                const userPhotoSnapshot = await userPhotoRef.put(userPhotoFile);
                console.log('User photo uploaded.');
                const documentIdSnapshot = await documentIdRef.put(documentIdFile);
                console.log('Document ID uploaded.');

                const userPhotoURL = await userPhotoSnapshot.ref.getDownloadURL();
                const documentIdURL = await documentIdSnapshot.ref.getDownloadURL();

                console.log('File URLs obtained.');
                console.log('User Photo URL:', userPhotoURL);
                console.log('Document ID URL:', documentIdURL);

                console.log('Saving data to Firestore...');
                const docRef = await db.collection('cases').add({
                    username: username,
                    phoneNumber: phoneNumber,
                    description: description,
                    isUrgent: isUrgent,
                    location: userLocation,
                    userPhotoURL: userPhotoURL,
                    documentIdURL: documentIdURL,
                    caseStatus: 'New', // Initial status
                    timestamp: firebase.firestore.FieldValue.serverTimestamp()
                });

                console.log('Document written with ID: ', docRef.id);

                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Complaint';
                console.log('Submission process finished. Button re-enabled.');

                // --- REDIRECTION FOR URGENT CASES ---
                console.log("Checking if isUrgent is true for redirection:", isUrgent);
                if (isUrgent) {
                    showMessage('Urgent case submitted! Redirecting to tracking page...', 'success');
                    console.log(`Redirecting to track_police.html?caseId=${docRef.id}`);
                    window.location.href = `track_police.html?caseId=${docRef.id}`;
                    return; // Stop further execution on this page
                } else {
                    // For non-urgent cases, show success message and reset form
                    showMessage('Complaint submitted successfully! Your Case ID is: ' + docRef.id, 'success');
                    registrationForm.reset();
                    console.log('Form reset.');
                    setTimeout(hideMessage, 7000);
                }

            } catch (error) {
                console.error('Error submitting complaint:', error);
                showMessage('There was an error submitting your complaint. Please try again. Error: ' + error.message, 'error');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Complaint';
                console.log('Error occurred. Button re-enabled.');
                setTimeout(hideMessage, 10000);
            }
        });
    }
});