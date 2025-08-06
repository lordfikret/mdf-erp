
export type PartMapping = {
  partNumber: string;
  partName: string;
};

// Bu listeyi kendi parça numaralarınız ve adlarınızla genişletebilirsiniz.
export const partMappings: PartMapping[] = [
  // Kovan Pres
  { partNumber: 'P-1001', partName: '9mm Kovan Zımbası' },
  { partNumber: 'P-1002', partName: '5.56mm Kovan Zımbası' },
  { partNumber: 'P-1003', partName: '7.62mm Kovan Zımbası' },
  { partNumber: 'P-1004', partName: '9mm Kovan Kalıbı' },
  { partNumber: 'P-1005', partName: '5.56mm Kovan Kalıbı' },

  // Cup
  { partNumber: 'C-2001', partName: '9mm Cup Zımbası' },
  { partNumber: 'C-2002', partName: '5.56mm Cup Zımbası' },
  { partNumber: 'C-2003', partName: '9mm Cup Kalıbı' },
  { partNumber: 'C-2004', partName: '5.56mm Cup Kalıbı' },

  // Örs
  { partNumber: 'A-3001', partName: '9mm Örs Zımbası' },
  { partNumber: 'A-3002', partName: '5.56mm Örs Zımbası' },
  { partNumber: 'A-3003', partName: '9mm Örs Kalıbı' },
  { partNumber: 'A-3004', partName: '5.56mm Örs Kalıbı' },

  // Leadcore
  { partNumber: 'L-4001', partName: '9mm Leadcore Kalıbı' },
  { partNumber: 'L-4002', partName: '5.56mm Leadcore Kalıbı' },
  { partNumber: 'L-4003', partName: '7.62mm Leadcore Kalıbı' },
  
  // FMJ Pres
  { partNumber: 'F-5001', partName: '9mm FMJ Pres Zımbası' },
  { partNumber: 'F-5002', partName: '5.56mm FMJ Pres Zımbası' },
  { partNumber: 'F-5003', partName: '9mm FMJ Pres Kalıbı' },
  { partNumber: 'F-5004', partName: '5.56mm FMJ Pres Kalıbı' },
];
