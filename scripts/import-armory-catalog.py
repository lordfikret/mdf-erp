"""Import only the four catalog columns into the restricted, local preview."""
import json
import os
import sys
from pathlib import Path
from openpyxl import load_workbook

dest = Path.home() / "Library/Application Support/MedefERP/local-catalog"
if not json.loads((dest / "readers.json").read_text()):
    sys.exit("Önce yerel okuyucu tanımlanmalı.")
book = load_workbook(sys.argv[1], read_only=True, data_only=True)
sheet = iter(book["SİLAHLAR"].values)
headers = [str(x).strip() for x in next(sheet)]
cols = [headers.index(x) for x in ("No", "Marka", "Model", "Türü")]
rows = []
for row in sheet:
    number, *fields = (row[i] for i in cols)
    if isinstance(number, float) and number.is_integer():
        number = int(number)
    if number is None or not str(number).strip().isdigit():
        continue
    rows.append(dict(zip(("number", "brand", "model", "type"), [int(number), *(str(x).strip() if x is not None else "" for x in fields)])))
if not rows or len({r["number"] for r in rows}) != len(rows):
    sys.exit("Sıra numaraları doğrulanamadı.")
with os.fdopen(os.open(dest / "catalog.json", os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as output:
    json.dump(rows, output, ensure_ascii=False)
print(f"{len(rows)} kayıt aktarıldı.")
