
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Removes keys with undefined values from an object
export function removeUndefinedFields<T extends object>(obj: T): Partial<T> {
  const newObj: Partial<T> = {};
  for (const key in obj) {
    if (obj[key] !== undefined) {
      newObj[key] = obj[key];
    }
  }
  return newObj;
}

export function parseTurkishDate(dateString: string): Date {
  if (!dateString) return new Date(0); // Return epoch for invalid input

  // First, try parsing with a standard format if possible
  const isoDate = new Date(dateString);
  if (!isNaN(isoDate.getTime())) {
      return isoDate;
  }

  // Fallback to custom Turkish format parsing
  try {
    // Handle formats like "12 Tem 2024" or "12.07.2024 15:30:00"
    const months: { [key: string]: number } = {
      'Oca': 0, 'Şub': 1, 'Mar': 2, 'Nis': 3, 'May': 4, 'Haz': 5,
      'Tem': 6, 'Ağu': 7, 'Eyl': 8, 'Eki': 9, 'Kas': 10, 'Ara': 11
    };
    
    const parts = dateString.split(' ');
    
    let day: number, month: number, year: number;
    let hours = 0, minutes = 0, seconds = 0;

    if (parts[0].includes('.')) { // Format: 12.07.2024 15:30:00
      const datePart = parts[0].split('.').map(Number);
      [day, month, year] = datePart;
      month -= 1; // Adjust month to be 0-indexed

      if (parts.length > 1) {
        const timePart = parts[1].split(':').map(Number);
        [hours, minutes, seconds] = timePart;
      }
    } else { // Format: 12 Tem 2024
      day = parseInt(parts[0], 10);
      month = months[parts[1]];
      year = parseInt(parts[2], 10);
    }
    
    if (isNaN(day) || isNaN(month) || isNaN(year)) {
      return new Date(0);
    }
    
    return new Date(year, month, day, hours, minutes, seconds || 0);
  } catch (e) {
    console.error("Failed to parse Turkish date:", dateString, e);
    return new Date(0); // Return a default value on failure
  }
}

    