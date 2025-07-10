// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

// TODO: Add your own Firebase configuration from your Firebase project settings
const firebaseConfig = {
  apiKey: "AIzaSyBDgh27atN6Yghy99lTEjvtK7zND1glyeo",
  authDomain: "retim-takip.firebaseapp.com",
  projectId: "retim-takip",
  storageBucket: "retim-takip.appspot.com",
  messagingSenderId: "153276903098",
  appId: "1:153276903098:web:86256468fc29a4d0a0dc83"
};

// Initialize Firebase for SSR
let app: FirebaseApp;
if (getApps().length === 0) {
  app = initializeApp(firebaseConfig);
} else {
  app = getApp();
}

const db = getFirestore(app);
const auth = getAuth(app);

export { app, db, auth };
