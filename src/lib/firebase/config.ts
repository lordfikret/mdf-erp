// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";

// TODO: Add your own Firebase configuration from your Firebase project settings
const firebaseConfig = {
  apiKey: "AIzaSyBDgh27atN6Yghy99lTEjvtK7zND1glyeo",
  authDomain: "retim-takip.firebaseapp.com",
  projectId: "retim-takip",
  storageBucket: "retim-takip.appspot.com",
  messagingSenderId: "153276903098",
  appId: "1:153276903098:web:86256468fc29a4d0a0dc83"
};

// Initialize Firebase
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const db = getFirestore(app);
const auth = getAuth(app);
const storage = getStorage(app);

export { app, db, auth, storage };
