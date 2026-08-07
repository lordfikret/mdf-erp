import fs from "fs";
import path from "path";

/**
 * The form id is the canonical key used by Firestore. File names are kept in
 * one place so similarly-prefixed templates cannot resolve to the wrong file.
 */
export const QC_TEMPLATE_FILENAMES: Record<string, string> = {
  "FR-URT-FFD-02": "FR-URT-FFD-02  0,223 REM Kapsül Çakma ve Perçinleme Kalite Kontrol Formu.xlsx",
  "FR-URT-FFD-07": "FR-URT-FFD-07 0,223 REM Fişek Kalite Kontrol Formu.xlsx",
  "FR-URT-FFD-08": "FR-URT-FFD-08 0,223 REM Fişek Optik Kalite Kontrol Formu.xlsx",
  "FR-URT-FFD-09": "FR-URT-FFD-09 0,223 REM Tartım Doğrulama Formu.xlsx",
  "FR-URT-FFD-11": "FR-URT-FFD-11 0,223 REM Paketleme Kalite Kontrol Formu.xlsx",
  "FR-URT-FFD-13": "FR-URT-FFD-13 0,223 REM Dolum Makinası Üretim Adetleri Kayıt Formuu.xlsx",
  "FR-URT-FFD-14": "FR-URT-FFD-14 0,223 REM Kapsül Çakma Makinası Üretim Adetleri Kayıt Formu.xlsx",
  "FR-URT-FFD-14-TARTIM": "FR-URT-FFD-14 0,223 REM Tartım Adet Formu.xlsx",
  "FR-URT-FFD-17": "FR-URT-FFD-17 0,223 REM Laklama Makinası Üretim Adetleri Kayıt Formu.xlsx",
};

const normalize = (value: string) => value.trim().toLocaleLowerCase("tr-TR");

export function resolveQcTemplatePath(workspaceRoot: string, formType: string): string | null {
  const dirPath = path.join(workspaceRoot, "Üretim Kontrol Formları");
  if (!formType || !fs.existsSync(dirPath)) return null;

  const mappedFilename = QC_TEMPLATE_FILENAMES[formType];
  if (mappedFilename) {
    const mappedPath = path.join(dirPath, mappedFilename);
    if (fs.existsSync(mappedPath)) return mappedPath;
  }

  // Custom templates remain supported, but only an exact filename or a
  // unique boundary-safe match may be used. Never choose the first prefix hit.
  const files = fs.readdirSync(dirPath)
    .filter(file => !file.startsWith("~$") && /\.xlsx$/i.test(file));
  const exact = files.find(file => normalize(file) === normalize(formType));
  if (exact) return path.join(dirPath, exact);

  const requested = normalize(formType);
  const candidates = files.filter(file => {
    const name = normalize(file).replace(/\.xlsx$/i, "");
    return name === requested || name.startsWith(`${requested} `) || name.startsWith(`${requested}-`);
  });
  return candidates.length === 1 ? path.join(dirPath, candidates[0]) : null;
}
