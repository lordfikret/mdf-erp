
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function parseTurkishDate(dateString: string): Date {
  if (!dateString) return new Date(0); // Return epoch for invalid input to sort it last/first
  try {
    const parts = dateString.split(' ');
    const datePart = parts[0];
    const timePart = parts.length > 1 ? parts[1] : '00:00:00';

    const [day, month, year] = datePart.split('.').map(s => parseInt(s, 10));
    
    const timeParts = timePart.split(':');
    const hours = parseInt(timeParts[0], 10) || 0;
    const minutes = parseInt(timeParts[1], 10) || 0;
    const seconds = parseInt(timeParts[2], 10) || 0;
    
    if (isNaN(day) || isNaN(month) || isNaN(year)) {
      return new Date(0);
    }
    
    // Month is 0-indexed in JavaScript Date
    return new Date(year, month - 1, day, hours, minutes, seconds);
  } catch (e) {
    console.error("Failed to parse Turkish date:", dateString, e);
    return new Date(0); // Return a default value on failure
  }
}
