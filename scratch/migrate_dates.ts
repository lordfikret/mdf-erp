import { db } from './src/lib/firebase/config';
import { collection, getDocs, doc, updateDoc, query, where } from 'firebase/firestore';
import { parse, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';

async function migrateProductionEntries() {
  console.log("Starting migration for productionEntries...");
  const colRef = collection(db, 'productionEntries');
  const snapshot = await getDocs(colRef);
  
  let count = 0;
  for (const fireDoc of snapshot.docs) {
    const data = fireDoc.data();
    if (!data.queryTimestamp && data.timestamp) {
      try {
        // Parse Turkish date format "dd.MM.yyyy HH:mm:ss"
        let date = parse(data.timestamp, 'dd.MM.yyyy HH:mm:ss', new Date(), { locale: tr });
        
        if (isNaN(date.getTime())) {
            // Try ISO format just in case
            date = parseISO(data.timestamp);
        }

        if (!isNaN(date.getTime())) {
          await updateDoc(doc(db, 'productionEntries', fireDoc.id), {
            queryTimestamp: date.toISOString()
          });
          count++;
          if (count % 50 === 0) console.log(`Updated ${count} documents...`);
        }
      } catch (e) {
        console.error(`Error parsing date for doc ${fireDoc.id}:`, e);
      }
    }
  }
  console.log(`Migration finished. Updated ${count} documents.`);
}

migrateProductionEntries();
