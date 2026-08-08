
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Removes keys with undefined values from an object, including nested objects and arrays.
export function removeUndefinedFields<T extends object>(obj: T): Partial<T> {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => removeUndefinedFields(item)) as unknown as Partial<T>;
  }

  if (typeof obj !== 'object') {
    return obj;
  }

  // Preserve Firestore sentinels (arrayUnion, increment, deleteField, ...),
  // Dates and other class instances. Recursing into these objects corrupts
  // their internal representation before updateDoc receives them.
  const prototype = Object.getPrototypeOf(obj);
  if (prototype !== Object.prototype && prototype !== null) {
    return obj;
  }

  const newObj: Partial<T> = {};
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      const value = obj[key];
      if (value !== undefined) {
        // Recursively clean nested objects
        if (typeof value === 'object' && value !== null) {
          (newObj as any)[key] = removeUndefinedFields(value as object);
        } else {
          (newObj as any)[key] = value;
        }
      }
    }
  }
  return newObj;
}


export function parseTurkishDate(dateString: string): Date | null {
  if (!dateString) return null; // Return null for invalid input

  const isoDate = new Date(dateString);
  if (!isNaN(isoDate.getTime()) && dateString.includes('T')) {
    return isoDate;
  }

  // Handle "GG.AA.YYYY SS:DD:ss" or "GG.AA.YYYY" format
  const regex = /(\d{2})\.(\d{2})\.(\d{4})(?:\s(\d{2}):(\d{2}):(\d{2}))?/;
  const match = dateString.match(regex);
  
  if (match) {
    const [, day, month, year, hours = 0, minutes = 0, seconds = 0] = match.map(Number);
    // Month is 0-indexed in JavaScript Date
    return new Date(year, month - 1, day, hours, minutes, seconds);
  }

  // Handle formats like "12 Tem 2024"
  try {
    const months: { [key: string]: number } = {
      'Oca': 0, 'Şub': 1, 'Mar': 2, 'Nis': 3, 'May': 4, 'Haz': 5,
      'Tem': 6, 'Ağu': 7, 'Eyl': 8, 'Eki': 9, 'Kas': 10, 'Ara': 11
    };
    
    const parts = dateString.split(' ');
    
    if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const month = months[parts[1]];
      const year = parseInt(parts[2], 10);
      
      if (!isNaN(day) && month !== undefined && !isNaN(year)) {
        return new Date(year, month, day);
      }
    }
  } catch (e) {
    console.error("Failed to parse Turkish date with textual month:", dateString, e);
  }

  // Fallback for other potential formats, though it might be less reliable
  const fallbackDate = new Date(dateString.replace(/(\d{2})\.(\d{2})\.(\d{4})/, '$2/$1/$3'));
  if (!isNaN(fallbackDate.getTime())) {
    return fallbackDate;
  }

  return null; // Return null on failure
}
