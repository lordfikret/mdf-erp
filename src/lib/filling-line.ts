export type FillingLineProcess = string;
export type FillingLineLine = string;

export type FillingLineField = {
  key: string;
  label: string;
  type?: 'text' | 'number';
  width?: number;
  required?: boolean;
  group?: 'scrap' | 'secondQuality' | 'production';
  computed?: boolean;
  metricName?: string;
  metricIds?: Record<string, string>;
  machineScoped?: boolean;
};

export type FillingLineRecord = {
  id: string;
  processType: FillingLineProcess;
  date: string;
  shift: string;
  workOrderId: string;
  workOrderNumber: string;
  machineName?: string;
  values: Record<string, string>;
  createdAt: string;
  createdBy: string;
  createdByName?: string;
  updatedAt: string;
  updatedBy: string;
  updatedByName?: string;
  productionEntryId?: string;
  syncStatus?: 'synced' | 'failed';
  syncError?: string;
  fieldsSnapshot?: FillingLineField[];
  metricDefinitionsSnapshot?: import('./data').MetricDefinition[];
};

export type FillingLineConfiguration = {
  processType: FillingLineProcess;
  line: FillingLineLine;
  processName: string;
  shortLabel: string;
  description?: string;
  fields: FillingLineField[];
  departmentName?: string;
  productionMachineName?: string;
  updatedAt?: string;
  updatedBy?: string;
  legacyFields?: FillingLineField[];
};

export type FillingLineProcessConfig = {
  label: string;
  shortLabel: string;
  description: string;
  fields: FillingLineField[];
  departmentName?: string;
};

const packagingFields: FillingLineField[] = [
  { key: 'operator', label: 'Operatör', width: 160, required: true },
  { key: 'cartridgeTrackingNo', label: 'Fişek Takip Numarası', width: 160, required: true },
  { key: 'lotNo', label: 'Lot No', width: 130, required: true },
  { key: 'caseTipDeformed', label: 'Kovan Uç Formu Deforme', type: 'number', width: 135, group: 'scrap' },
  { key: 'caseCracked', label: 'Kovan Çatlak', type: 'number', width: 115, group: 'scrap' },
  { key: 'coreScrap', label: 'Çekirdek Hurda', type: 'number', width: 120, group: 'scrap' },
  { key: 'caseScrap', label: 'Kovan Hurda', type: 'number', width: 110, group: 'scrap' },
  { key: 'fullForm', label: 'Full Form', type: 'number', width: 100, group: 'scrap' },
  { key: 'thinClaw', label: 'Tırnak İnce', type: 'number', width: 100, group: 'scrap' },
  { key: 'primerIncorrect', label: 'Kapsül Hatalı Çakılmış', type: 'number', width: 145, group: 'scrap' },
  { key: 'feeding', label: 'Besleme', type: 'number', width: 90, group: 'scrap' },
  { key: 'minnak', label: 'Minnak', type: 'number', width: 85, group: 'scrap' },
  { key: 'scrapTotal', label: 'Hurda Toplam', type: 'number', width: 115, computed: true },
  { key: 'shortCartridge', label: 'Fişek Boyu Kısa', type: 'number', width: 120, group: 'secondQuality' },
  { key: 'caseSurfaceScratch', label: 'Kovan Yüzeyi Çizik', type: 'number', width: 130, group: 'secondQuality' },
  { key: 'coreSurfaceScratch', label: 'Çekirdek Yüzeyi Çizik', type: 'number', width: 140, group: 'secondQuality' },
  { key: 'primerDeformed', label: 'Kapsül Deforme / Çizik', type: 'number', width: 145, group: 'secondQuality' },
  { key: 'clawScratch', label: 'Tırnak Çizik', type: 'number', width: 105, group: 'secondQuality' },
  { key: 'primerLacquerError', label: 'Kapsül Laklama Hatası', type: 'number', width: 145, group: 'secondQuality' },
  { key: 'brandScratch', label: 'Marka Çizik', type: 'number', width: 105, group: 'secondQuality' },
  { key: 'stainedProduct', label: 'Lekeli Ürün', type: 'number', width: 105, group: 'secondQuality' },
  { key: 'secondQualityTotal', label: 'B Kalite Toplam', type: 'number', width: 125, computed: true },
  { key: 'packagingQuantity', label: 'Paketleme Adedi', type: 'number', width: 135, required: true, group: 'production' },
  { key: 'witnessSampleQuantity', label: 'Şahit Numune', type: 'number', width: 115 },
];

const primerFields: FillingLineField[] = [
  { key: 'primedCaseTrackingNo', label: 'Kapsüllü Kovan Takip Numarası', width: 190, required: true },
  { key: 'revision', label: 'Revizyon', width: 90 },
  { key: 'caseTrackingNo', label: 'Kovan Takip Numarası', width: 165, required: true },
  { key: 'primerLotNo', label: 'Kapsül Lot No', width: 160, required: true },
  { key: 'productionQuantity', label: 'Üretim Adedi', type: 'number', width: 125, required: true, group: 'production' },
  { key: 'primedCaseScrap', label: 'Kapsüllü Kovan Hurda', type: 'number', width: 150, group: 'scrap' },
  { key: 'primerScrap', label: 'Kapsül Hurda', type: 'number', width: 115, group: 'scrap' },
  { key: 'operator', label: 'Operatör', width: 145, required: true },
];

const fillingFields: FillingLineField[] = [
  { key: 'trackingNo', label: 'Takip Numarası', width: 150, required: true },
  { key: 'primedCaseTrackingNo', label: 'Kapsüllü Kovan Takip Numarası', width: 195, required: true },
  { key: 'powderLot', label: 'Barut Lot', width: 150, required: true },
  { key: 'powderWeight', label: 'Barut Gramajı', width: 135, required: true },
  { key: 'fmjTrackingNo', label: 'FMJ Takip Numarası', width: 165, required: true },
  { key: 'productionQuantity', label: 'Üretim Adedi', type: 'number', width: 125, required: true, group: 'production' },
  { key: 'coreScrap', label: 'Çekirdek Hurda', type: 'number', width: 120, group: 'scrap' },
  { key: 'caseScrap', label: 'Kovan Hurda', type: 'number', width: 110, group: 'scrap' },
  { key: 'cartridgeScrap', label: 'Fişek Hurda', type: 'number', width: 110, group: 'scrap' },
  { key: 'operator', label: 'Operatör', width: 145, required: true },
  { key: 'brand', label: 'Marka', width: 145 },
];

const common556Fields: FillingLineField[] = [
  { key: 'trackingNo', label: 'Takip Numarası', width: 155, required: true },
  { key: 'lotNo', label: 'Lot No', width: 140, required: true },
  { key: 'productionQuantity', label: 'Üretim Adedi', type: 'number', width: 125, required: true, group: 'production' },
  { key: 'scrapQuantity', label: 'Hurda', type: 'number', width: 105, group: 'scrap' },
  { key: 'operator', label: 'Operatör', width: 145, required: true },
  { key: 'note', label: 'Açıklama', width: 220 },
];

const primer556Fields: FillingLineField[] = [
  { key: 'caseTrackingNo', label: 'Kovan Takip Numarası', width: 175, required: true },
  { key: 'primerTrackingNo', label: 'Kapsül Takip Numarası', width: 175, required: true },
  { key: 'primedCaseTrackingNo', label: 'Kapsüllü Kovan Takip No', width: 190, required: true },
  { key: 'productionQuantity', label: 'Üretim Adedi', type: 'number', width: 125, required: true, group: 'production' },
  { key: 'scrapQuantity', label: 'Hurda Adedi', type: 'number', width: 110, group: 'scrap' },
  { key: 'notes', label: 'Açıklamalar', width: 220 },
];

const filling556Fields: FillingLineField[] = [
  { key: 'primedCaseTrackingNo', label: 'Kapsüllü Kovan Takip No', width: 190, required: true },
  { key: 'powderLotNo', label: 'Barut Lot No', width: 150, required: true },
  { key: 'powderWeight', label: 'Barut Gramaj', width: 130, required: true },
  { key: 'fmjTrackingNo', label: 'FMJ Takip No', width: 155, required: true },
  { key: 'cartridgeTrackingNo', label: 'Fişek Takip No', width: 155, required: true },
  { key: 'productionQuantity', label: 'Üretim Adedi', type: 'number', width: 125, required: true, group: 'production' },
  { key: 'scrapQuantity', label: 'Hurda Adedi', type: 'number', width: 110, group: 'scrap' },
  { key: 'notes', label: 'Açıklamalar', width: 220 },
];

const packaging556Fields: FillingLineField[] = [
  { key: 'cartridgeTrackingNo', label: 'Fişek Takip No', width: 155, required: true },
  { key: 'lotNo', label: 'Lot No', width: 135, required: true },
  { key: 'caseTipDeformed', label: 'Kovan Uç Formu Deforme', type: 'number', width: 145, group: 'scrap' },
  { key: 'caseCracked', label: 'Kovan Çatlak', type: 'number', width: 115, group: 'scrap' },
  { key: 'coreScrap', label: 'Çekirdek Hurda', type: 'number', width: 120, group: 'scrap' },
  { key: 'thinClaw', label: 'Tırnak İnce', type: 'number', width: 105, group: 'scrap' },
  { key: 'primerIncorrect', label: 'Kapsül Hatalı Çakılmış', type: 'number', width: 150, group: 'scrap' },
  { key: 'minnak', label: 'Minnak', type: 'number', width: 90, group: 'scrap' },
  { key: 'scrapTotal', label: 'Hurda Toplam', type: 'number', width: 115, computed: true },
  { key: 'shortCartridge', label: 'Fişek Boyu Kısa', type: 'number', width: 125, group: 'secondQuality' },
  { key: 'caseSurfaceScratch', label: 'Kovan Yüzeyi Çizik', type: 'number', width: 135, group: 'secondQuality' },
  { key: 'coreSurfaceScratch', label: 'Çekirdek Yüzeyi Çizik', type: 'number', width: 145, group: 'secondQuality' },
  { key: 'primerDeformed', label: 'Kapsül Deforme', type: 'number', width: 120, group: 'secondQuality' },
  { key: 'clawScratch', label: 'Tırnak Çizik', type: 'number', width: 105, group: 'secondQuality' },
  { key: 'primerLacquerError', label: 'Kapsül Laklama Hatası', type: 'number', width: 150, group: 'secondQuality' },
  { key: 'brandScratch', label: 'Marka Çizik', type: 'number', width: 105, group: 'secondQuality' },
  { key: 'stainedProduct', label: 'Lekeli Ürün', type: 'number', width: 105, group: 'secondQuality' },
  { key: 'secondQualityTotal', label: 'B Kalite Toplam', type: 'number', width: 130, computed: true },
  { key: 'packagingQuantity', label: 'Paketleme Adedi', type: 'number', width: 135, required: true, group: 'production' },
  { key: 'witnessSampleQuantity', label: 'Şahit Numune', type: 'number', width: 115 },
  { key: 'notes', label: 'Açıklamalar', width: 220 },
];

export const fillingLineProcessConfigs: Record<string, FillingLineProcessConfig> = {
  packaging: {
    label: '9mm Paketleme',
    shortLabel: 'Paketleme',
    description: '%100 ürün kontrolü, hurda, B kalite ve paketleme adetleri',
    fields: packagingFields,
  },
  primer: {
    label: '9mm Kapsül Çakma',
    shortLabel: 'Kapsül Çakma',
    description: 'Kapsüllü kovan üretimi, kapsül ve kovan hurda takibi',
    fields: primerFields,
  },
  filling: {
    label: '9mm Dolum',
    shortLabel: 'Dolum',
    description: 'Barut, kapsüllü kovan ve FMJ takip bilgileri',
    fields: fillingFields,
  },
  sorting: {
    label: '5.56 Tarım',
    shortLabel: '5.56 Tarım',
    description: 'Geçici temel alanlar; gerçek form örneğiyle ayrıntılandırılabilir',
    fields: common556Fields,
  },
  optical: {
    label: '5.56 Optik',
    shortLabel: '5.56 Optik',
    description: 'Geçici temel alanlar; gerçek form örneğiyle ayrıntılandırılabilir',
    fields: common556Fields,
  },
  primer556: {
    label: '5.56 Kapsül Çakma',
    shortLabel: 'Kapsül Çakma',
    description: 'Kovan, kapsül ve kapsüllü kovan takip bilgileri',
    fields: primer556Fields,
    departmentName: 'Kapsül Çakma (5.56mm)',
  },
  filling556: {
    label: '5.56 Dolum',
    shortLabel: 'Dolum',
    description: 'Barut, FMJ, kapsüllü kovan ve fişek takip bilgileri',
    fields: filling556Fields,
    departmentName: 'Dolum Bölümü (5.56mm)',
  },
  packaging556: {
    label: '5.56 Paketleme',
    shortLabel: 'Paketleme',
    description: 'Hurda, B kalite ve paketleme adetleri',
    fields: packaging556Fields,
    departmentName: 'Paketleme Bölümü (5.56mm)',
  },
};

export const fillingLineProcessesByLine: Record<string, FillingLineProcess[]> = {
  '9mm': ['packaging', 'primer', 'filling'],
  '5.56': ['primer556', 'filling556', 'sorting', 'optical', 'packaging556'],
};

const processes556 = new Set(fillingLineProcessesByLine['5.56']);

export const fillingLineForProcess = (processType: FillingLineProcess): FillingLineLine => processes556.has(processType) ? '5.56' : '9mm';

export const defaultFillingLineConfiguration = (processType: FillingLineProcess): FillingLineConfiguration => ({
  processType,
  line: fillingLineForProcess(processType),
  processName: fillingLineProcessConfigs[processType]?.label || 'Yeni Üretim Bölümü',
  shortLabel: fillingLineProcessConfigs[processType]?.shortLabel || 'Yeni Bölüm',
  description: fillingLineProcessConfigs[processType]?.description || '',
  fields: (fillingLineProcessConfigs[processType]?.fields || common556Fields).map(field => ({ ...field })),
  departmentName: fillingLineProcessConfigs[processType]?.departmentName || '',
  productionMachineName: '',
});

export const emptyFillingLineValues = (processType: FillingLineProcess) => Object.fromEntries(
  (fillingLineProcessConfigs[processType]?.fields || common556Fields)
    .filter(field => !field.computed)
    .map(field => [field.key, '']),
);

export const parseFillingLineNumber = (value: string | undefined) => {
  const compact = String(value || '').replace(/\s/g, '');
  const normalized = /^[+-]?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(compact) ? compact.replace(/\./g, '') : compact;
  return Number(normalized.replace(',', '.'));
};

const numericValue = (value: string | undefined) => {
  const number = parseFillingLineNumber(value);
  return Number.isFinite(number) ? number : 0;
};

export const computedFillingLineValue = (
  processType: FillingLineProcess,
  field: FillingLineField,
  values: Record<string, string>,
  fields: FillingLineField[] = fillingLineProcessConfigs[processType]?.fields || common556Fields,
) => {
  if (!field.computed) return values[field.key] || '';
  const group = field.key === 'scrapTotal' ? 'scrap' : 'secondQuality';
  const total = fields
    .filter(item => item.group === group)
    .reduce((sum, item) => sum + numericValue(values[item.key]), 0);
  return total ? String(total) : '';
};

export const fillingLineRecordTotal = (
  processType: FillingLineProcess,
  records: FillingLineRecord[],
  group: 'scrap' | 'secondQuality' | 'production',
) => records.reduce((recordTotal, record) => recordTotal + fillingLineProcessConfigs[processType].fields
  .filter(field => field.group === group)
  .reduce((sum, field) => sum + numericValue(record.values[field.key]), 0), 0);

export const fillingLineValuesTotal = (
  fields: FillingLineField[],
  values: Record<string, string>,
  group: 'scrap' | 'secondQuality' | 'production',
) => fields.filter(field => field.group === group && !field.computed)
  .reduce((sum, field) => sum + numericValue(values[field.key]), 0);

export const isPackagingProcess = (processType: FillingLineProcess) => processType === 'packaging' || processType === 'packaging556';

const mandatoryPackagingFields: FillingLineField[] = [
  { key: 'secondQualityTotal', label: 'B Kalite Toplam', type: 'number', width: 125, computed: true },
  { key: 'coreScrap', label: 'Çekirdek Hurda', type: 'number', width: 120, group: 'scrap' },
  { key: 'stainedProduct', label: 'Lekeli Ürün', type: 'number', width: 105, group: 'secondQuality' },
  { key: 'witnessSampleQuantity', label: 'Şahit Numune', type: 'number', width: 115 },
];

export const ensurePackagingReportFields = (
  processType: FillingLineProcess,
  fields: FillingLineField[],
) => {
  if (!isPackagingProcess(processType)) return fields;
  const existingKeys = new Set(fields.map(field => field.key));
  return [...fields, ...mandatoryPackagingFields.filter(field => !existingKeys.has(field.key)).map(field => ({ ...field }))];
};

export type PackagingReportDetail = {
  key: string;
  label: string;
  quantity: number;
  rate: number;
};

export type PackagingReportSummary = {
  aQuality: number;
  secondQuality: number;
  scrap: number;
  witnessSample: number;
  totalProduction: number;
  aQualityRate: number;
  secondQualityRate: number;
  scrapRate: number;
  witnessSampleRate: number;
  secondQualityDetails: PackagingReportDetail[];
  scrapDetails: PackagingReportDetail[];
};

export const packagingReportSummary = (
  fields: FillingLineField[],
  records: FillingLineRecord[],
): PackagingReportSummary => {
  const recordFields = (record: FillingLineRecord) => record.fieldsSnapshot || fields;
  const sumGroup = (group: 'scrap' | 'secondQuality' | 'production') => records.reduce(
    (total, record) => total + fillingLineValuesTotal(recordFields(record), record.values || {}, group),
    0,
  );
  const allFields = [...new Map([...fields, ...records.flatMap(record => recordFields(record))].map(field => [`${field.key}:${field.group}`, field])).values()];
  const details = (group: 'scrap' | 'secondQuality') => allFields
    .filter(field => field.group === group && !field.computed)
    .map(field => ({
      key: field.key,
      label: field.key === 'primerDeformed' ? 'Kapsül Çizik' : field.label,
      quantity: records.reduce((total, record) => total + (recordFields(record).some(item => item.key === field.key && item.group === group && !item.computed) ? numericValue(record.values?.[field.key]) : 0), 0),
      rate: 0,
    }));
  const aQuality = sumGroup('production');
  const secondQuality = sumGroup('secondQuality');
  const scrap = sumGroup('scrap');
  const witnessSample = records.reduce((total, record) => total + numericValue(record.values?.witnessSampleQuantity), 0);
  const totalProduction = aQuality + secondQuality + scrap + witnessSample;
  const rate = (quantity: number) => totalProduction > 0 ? (quantity / totalProduction) * 100 : 0;
  return {
    aQuality,
    secondQuality,
    scrap,
    witnessSample,
    totalProduction,
    aQualityRate: rate(aQuality),
    secondQualityRate: rate(secondQuality),
    scrapRate: rate(scrap),
    witnessSampleRate: rate(witnessSample),
    secondQualityDetails: details('secondQuality').map(item => ({ ...item, rate: rate(item.quantity) })),
    scrapDetails: details('scrap').map(item => ({ ...item, rate: rate(item.quantity) })),
  };
};
