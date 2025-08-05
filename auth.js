// Firebase configuration (YOUR CORRECT API KEY HERE - Must match ALL other JS files)
const firebaseConfig = {
    apiKey: "AIzaSyAN48vLoNi6rkFQmdQZt1KWcXv_4aPeLHs", // This should be YOUR correct API key
    authDomain: "policedata-6ecd9.firebaseapp.com",
    projectId: "policedata-6ecd9",
    storageBucket: "policedata-6ecd9.firebasestorage.app",
    messagingSenderId: "666682289060",
    appId: "1:666682289060:web:38e46024579bcb138aaf31"
};

// Initialize Firebase
const app = firebase.initializeApp(firebaseConfig);
const auth = app.auth(); // Get Firebase Auth instance

let confirmationResult; // To store the result of the OTP send operation

// DOM Elements
const phoneAuthForm = document.getElementById('phoneAuthForm');
const phoneNumberInput = document.getElementById('phoneNumberInput');
const sendOtpBtn = document.getElementById('sendOtpBtn');
const otpSection = document.getElementById('otpSection');
const otpInput = document.getElementById('otpInput');
const verifyOtpBtn = document.getElementById('verifyOtpBtn');
const authMessage = document.getElementById('authMessage');

// Function to show/hide messages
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

// Global reCAPTCHA verifier (important for Phone Auth)
window.onloadCallback = function() {
    window.recaptchaVerifier = new firebase.auth.RecaptchaVerifier('recaptcha-container', {
        'size': 'invisible', // Or 'normal' for a visible widget
        'callback': (response) => {
            console.log('reCAPTCHA resolved automatically (invisible size).');
        },
        'expired-callback': () => {
            showAuthMessage('reCAPTCHA expired. Please try again.', 'error');
            sendOtpBtn.disabled = false;
            sendOtpBtn.textContent = 'Send OTP';
            if (window.recaptchaVerifier && window.recaptchaVerifier.reset) {
                 window.recaptchaVerifier.reset();
            }
        }
    });
    recaptchaVerifier.render().then(function(widgetId) {
        console.log('reCAPTCHA widget rendered with ID:', widgetId);
    });
};


// Event Listener for "Send OTP" button
sendOtpBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    hideAuthMessage();

    const phoneNumber = phoneNumberInput.value.trim();

    if (!phoneNumber) {
        showAuthMessage('Please enter a mobile number.', 'error');
        return;
    }

    sendOtpBtn.disabled = true;
    sendOtpBtn.textContent = 'Sending OTP...';

    try {
        const appVerifier = window.recaptchaVerifier;
        confirmationResult = await auth.signInWithPhoneNumber(phoneNumber, appVerifier);

        otpSection.style.display = 'block';
        sendOtpBtn.style.display = 'none';
        showAuthMessage('OTP sent successfully! Please enter the 6-digit code.', 'success');
        console.log('OTP sent for:', phoneNumber);

    } catch (error) {
        console.error('Error sending OTP:', error);
        let errorMessage = `Error sending OTP: ${error.message}`;
        if (error.code === 'auth/too-many-requests') {
            errorMessage = 'Too many requests. Please try again later.';
        } else if (error.code === 'auth/invalid-phone-number') {
            errorMessage = 'The phone number is invalid. Please check the format.';
        } else if (error.code === 'auth/web-storage-unsupported') {
            errorMessage = 'Local storage is not supported or blocked. Please enable cookies.';
        }
        showAuthMessage(errorMessage, 'error');
        sendOtpBtn.disabled = false;
        sendOtpBtn.textContent = 'Send OTP';
        if (window.recaptchaVerifier && window.recaptchaVerifier.reset) {
            window.recaptchaVerifier.reset();
        }
    }
});


// Event Listener for "Verify OTP" button
verifyOtpBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    hideAuthMessage();

    const otpCode = otpInput.value.trim();

    if (!otpCode || otpCode.length !== 6) {
        showAuthMessage('Please enter a valid 6-digit OTP.', 'error');
        return;
    }

    verifyOtpBtn.disabled = true;
    verifyOtpBtn.textContent = 'Verifying...';

    try {
        if (!confirmationResult) {
            throw new Error("Confirmation result not found. Please resend OTP.");
        }
        await confirmationResult.confirm(otpCode);
        console.log('User signed in successfully!');
        showAuthMessage('Login successful! Redirecting...', 'success');

        // Redirect to the main application page
        window.location.href = 'index.html';
        return; // Ensure no further code executes after redirect

    } catch (error) {
        console.error('Error verifying OTP:', error);
        let errorMessage = `Error verifying OTP: ${error.message}`;
        if (error.code === 'auth/invalid-verification-code') {
            errorMessage = 'Invalid OTP. Please check and try again.';
        } else if (error.code === 'auth/code-expired') {
            errorMessage = 'The OTP has expired. Please request a new one.';
        }
        showAuthMessage(errorMessage, 'error');
        verifyOtpBtn.disabled = false;
        verifyOtpBtn.textContent = 'Verify OTP';
        otpInput.value = '';
    }
});

// Check if a user is already logged in when the auth.html page loads
auth.onAuthStateChanged((user) => {
    if (user) {
        console.log('User already logged in:', user.phoneNumber);
        window.location.href = 'index.html';
        return; // Ensure no further code executes after redirect
    } else {
        console.log('No user logged in. Showing authentication form.');
    }
});