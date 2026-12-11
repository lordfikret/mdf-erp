"use client"

import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Award, Copy, Download, FileText, Loader2, PenTool, Plus, Printer, RefreshCw, Save, Settings2, Trash2, Upload, Users } from 'lucide-react';
import type { Shipment } from '@/lib/data';
import {
  DEFAULT_GAUGE_ITEMS,
  DEFAULT_HARDNESS_GROUPS,
  DEFAULT_QUALITY_CERTIFICATE_TEMPLATES,
  VISUAL_DEFECT_ITEMS,
  buildShipmentCertificateRows,
  generateCertificateMeasurements,
  incrementCertificateNumber,
  loadQualityCertificateSettings,
  matchTemplateForShipment,
  resolveTemplateSigners,
  saveQualityCertificateSettings,
  type CertificateLotRow,
  type QualityCertificateSigner,
  type QualityCertificateTemplate,
} from '@/lib/quality-certificates';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

type CertificatePrintContext = {
  shipment: Shipment;
  template: QualityCertificateTemplate;
  productName: string;
  grain: string;
  techDraw: string;
  startCertificateNumber: string;
  seedNonce: number;
  logoUrl: string;
};

const fmtFixed = (value: number, digits: number) => value.toFixed(digits);

function QualityCertificateListPage({
  rows,
  ctx,
}: {
  rows: CertificateLotRow[];
  ctx: CertificatePrintContext;
}) {
  const listDensity = rows.length > 32 ? 'qc-list-tight' : rows.length > 18 ? 'qc-list-compact' : 'qc-list-normal';
  return (
    <div className={`qc-page qc-list-page ${listDensity}`}>
      <div className="qc-list-header">
        <img src={ctx.logoUrl} alt="MD Logo" className="qc-list-logo" />
        <h1 className="qc-list-title">QUALITY CERTIFICATE LIST</h1>
        <div className="qc-list-spacer" />
      </div>

      <table className="qc-list-table">
        <thead>
          <tr>
            <th colSpan={5} className="qc-yellow qc-group-th">{(ctx.productName || ctx.template.productName || 'CARTRIDGE').toUpperCase()}</th>
          </tr>
          <tr>
            <th className="qc-yellow">CERTIFICATE NUMBER</th>
            <th className="qc-yellow">LOT NUMBER</th>
            <th className="qc-yellow">{(ctx.template.labels?.grain?.trim() || 'GRAIN').toUpperCase()}</th>
            <th className="qc-yellow">QTY. PCS</th>
            <th className="qc-yellow">PALLET</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id}>
              <td>{incrementCertificateNumber(ctx.startCertificateNumber, index)}</td>
              <td>{row.lotNumber}</td>
              <td>{ctx.grain}</td>
              <td>{row.quantity.toLocaleString('tr-TR')}</td>
              <td>{row.palletLabel}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function QualityCertificateSheetPage({
  row,
  certificateNumber,
  ctx,
}: {
  row: CertificateLotRow;
  certificateNumber: string;
  ctx: CertificatePrintContext;
}) {
  const { template } = ctx;
  const data = generateCertificateMeasurements(template, `${ctx.shipment.id}-${template.id}-${row.id}-${ctx.seedNonce}`);
  const fullLenSpec = template.dimensions.fullLengthSpec?.trim() || `${Math.min(template.dimensions.fullLength.min, template.dimensions.fullLength.max).toFixed(2)} - ${Math.max(template.dimensions.fullLength.min, template.dimensions.fullLength.max).toFixed(2)}`;
  const visualItems = template.visualDefects?.length ? template.visualDefects : VISUAL_DEFECT_ITEMS;
  const leakPass = template.leakTest.nok <= 1;
  const showCertDate = template.showCertificateDate === true;
  const certDateValue = template.certificateDate?.trim() || new Date().toLocaleDateString('tr-TR');
  const headerRowSpan = showCertDate ? 5 : 4;
  const dimensionsEnabled = template.dimensions.enabled !== false;
  const gaugesEnabled = template.gauges?.enabled === true;
  const hardnessEnabled = template.hardness?.enabled === true;
  const epvatEnabled = template.epvat.enabled !== false;
  const visualEnabled = template.visualInspectEnabled !== false;
  const leakEnabled = template.leakTest.enabled !== false;

  let secCounter = 0;
  const dimSectionNum = dimensionsEnabled ? ++secCounter : 0;
  const gaugeSectionNum = gaugesEnabled ? ++secCounter : 0;
  const hardnessSectionNum = hardnessEnabled ? ++secCounter : 0;
  const epvatSectionNum = epvatEnabled ? ++secCounter : 0;
  const visualSectionNum = visualEnabled ? ++secCounter : 0;
  const leakSectionNum = leakEnabled ? ++secCounter : 0;

  const gaugeItems = template.gauges?.items?.length ? template.gauges.items : DEFAULT_GAUGE_ITEMS;
  const rawLeakTitle = template.labels?.leakTestTitle?.trim();
  const leakSectionTitle = !rawLeakTitle || /^\d+\.\s*LEAK TEST$/i.test(rawLeakTitle)
    ? `${leakSectionNum}. LEAK TEST`
    : rawLeakTitle;
  const sampleCount = data.dimensions.length;
  const rightRowCount = (visualEnabled ? visualItems.length : 0) + (leakEnabled ? 4 : 0);
  const activeMajorSections = [dimensionsEnabled, gaugesEnabled, hardnessEnabled, epvatEnabled || visualEnabled || leakEnabled].filter(Boolean).length;
  const densityClass = (sampleCount > 14 || rightRowCount > 19 || activeMajorSections >= 3)
    ? 'qc-density-tight'
    : (sampleCount > 10 || rightRowCount > 16 || gaugesEnabled || hardnessEnabled)
      ? 'qc-density-compact'
      : 'qc-density-normal';

  return (
    <div className={`qc-page qc-cert-page ${densityClass}`}>
      <table className="qc-header-table">
        <tbody>
          <tr>
            <td rowSpan={headerRowSpan} className="qc-logo-cell">
              <img src={ctx.logoUrl} alt="MD Logo" className="qc-logo" />
            </td>
            <td rowSpan={headerRowSpan} className="qc-title-cell">QUALITY CERTIFICATE</td>
            <td className="qc-doc-label">{template.labels?.documentNumber?.trim() || 'Document Number'}</td>
            <td className="qc-doc-val">{template.documentNumber}</td>
          </tr>
          <tr>
            <td className="qc-doc-label">{template.labels?.revisionNo?.trim() || 'Doc.Revision No.'}</td>
            <td className="qc-doc-val">{template.revisionNo}</td>
          </tr>
          <tr>
            <td className="qc-doc-label">{template.labels?.revisionDate?.trim() || 'Doc.Revision Date'}</td>
            <td className="qc-doc-val">{template.revisionDate}</td>
          </tr>
          <tr>
            <td className="qc-doc-label">{template.labels?.publishedDate?.trim() || 'Doc.Published Date'}</td>
            <td className="qc-doc-val">{template.publishedDate}</td>
          </tr>
          {showCertDate && (
            <tr>
              <td className="qc-doc-label">{template.labels?.certificateDate?.trim() || 'Certificate Date'}</td>
              <td className="qc-doc-val">{certDateValue}</td>
            </tr>
          )}
        </tbody>
      </table>

      <table className="qc-info-table">
        <tbody>
          <tr>
            <td className="qc-lbl">Certificate #</td>
            <td className="qc-val">{certificateNumber}</td>
            <td className="qc-lbl">Product Name</td>
            <td className="qc-val">{ctx.productName}</td>
          </tr>
          <tr>
            <td className="qc-lbl">Customer</td>
            <td className="qc-val">{ctx.shipment.customerName || '—'}</td>
            <td className="qc-lbl">Order #</td>
            <td className="qc-val">{ctx.shipment.workOrderNumber || '—'}</td>
          </tr>
          <tr>
            <td className="qc-lbl">Pallet #</td>
            <td className="qc-val">{row.palletNumberText}</td>
            <td className="qc-lbl">Tech. Draw. #</td>
            <td className="qc-val">{ctx.techDraw || '—'}</td>
          </tr>
          <tr>
            <td className="qc-lbl">Lot #</td>
            <td className="qc-val">{row.lotNumber}</td>
            <td className="qc-lbl">{template.labels?.grain?.trim() || 'Grain'}</td>
            <td className="qc-val">{ctx.grain}</td>
          </tr>
          <tr>
            <td className="qc-lbl">Lot Quantity</td>
            <td className="qc-val">{row.quantity.toLocaleString('tr-TR')} pcs</td>
            <td className="qc-lbl">{template.labels?.sampleQuantity?.trim() || 'Sample Quantity'}</td>
            <td className="qc-val">{template.sampleQuantityText?.trim() || `${template.sampleQuantity} pcs`}</td>
          </tr>
          {(template.extraInfoFields?.[0]?.enabled || template.extraInfoFields?.[1]?.enabled) && (
            <tr>
              {template.extraInfoFields?.[0]?.enabled && template.extraInfoFields?.[1]?.enabled ? (
                <>
                  <td className="qc-lbl">{template.extraInfoFields[0].label || '—'}</td>
                  <td className="qc-val">{template.extraInfoFields[0].value || '—'}</td>
                  <td className="qc-lbl">{template.extraInfoFields[1].label || '—'}</td>
                  <td className="qc-val">{template.extraInfoFields[1].value || '—'}</td>
                </>
              ) : (
                (() => {
                  const single = template.extraInfoFields?.[0]?.enabled ? template.extraInfoFields[0] : template.extraInfoFields?.[1];
                  return (
                    <>
                      <td className="qc-lbl">{single?.label || '—'}</td>
                      <td colSpan={3} className="qc-val">{single?.value || '—'}</td>
                    </>
                  );
                })()
              )}
            </tr>
          )}
        </tbody>
      </table>

      <div className="qc-cert-body">
        {dimensionsEnabled && (
        <div>
          <div className="qc-section-bar">{dimSectionNum}.DIMENSIONS</div>
          <table className="qc-data-table">
            <thead>
              <tr>
                <th rowSpan={2} style={{ width: '6%' }}>Item</th>
                <th>{template.dimensions.fullLengthLabel?.trim() || 'Full Lenght'}</th>
                <th>{template.dimensions.cartridgeWeightLabel?.trim() || 'Cartridge Weight'}</th>
                <th>{template.dimensions.bulletExtForceLabel?.trim() || 'Bullet Ext. Force'}</th>
                {data.extraDimensions.map(col => (
                  <th key={col.id}>{col.label}</th>
                ))}
                {template.dimensions.fullFormGaugeEnabled !== false && (
                  <th>{template.dimensions.fullFormGaugeLabel?.trim() || 'FULL FORM GAUGE'}</th>
                )}
                {template.dimensions.fullLengthGaugeEnabled !== false && (
                  <th>{template.dimensions.fullLengthGaugeLabel?.trim() || 'FULL LENGHT GAUGE'}</th>
                )}
              </tr>
              <tr className="qc-spec-row">
                <td>{fullLenSpec}</td>
                <td>{template.dimensions.cartridgeWeightSpec || '≈ 12.5'}</td>
                <td>{template.dimensions.bulletExtForceSpec || 'Min. 200 N / 20.4 kgf'}</td>
                {data.extraDimensions.map(col => (
                  <td key={col.id}>{col.spec}</td>
                ))}
                {template.dimensions.fullFormGaugeEnabled !== false && <td>√ / X</td>}
                {template.dimensions.fullLengthGaugeEnabled !== false && <td>√ / X</td>}
              </tr>
            </thead>
            <tbody>
              {data.dimensions.map((item, idx) => (
                <tr key={item.item}>
                  <td>{item.item}</td>
                  <td>{fmtFixed(item.fullLength, 2)}</td>
                  <td>{fmtFixed(item.cartridgeWeight, 3)}</td>
                  <td>{fmtFixed(item.bulletExtForce, 2)}</td>
                  {data.extraDimensions.map(col => (
                    <td key={col.id}>{fmtFixed(col.values[idx] ?? 0, col.decimals)}</td>
                  ))}
                  {template.dimensions.fullFormGaugeEnabled !== false && <td>√</td>}
                  {template.dimensions.fullLengthGaugeEnabled !== false && <td>√</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}

        {gaugesEnabled && (
          <div>
            <div className="qc-section-bar">{gaugeSectionNum}. {template.gauges?.title?.trim() || 'GAUGES'}</div>
            <table className="qc-data-table">
              <thead>
                <tr>
                  <th rowSpan={2} style={{ width: '6%' }}>Item</th>
                  {gaugeItems.map(g => (
                    <th key={g.id}>{g.label || '—'}</th>
                  ))}
                </tr>
                <tr>
                  {gaugeItems.map(g => (
                    <td key={g.id} className="qc-yellow">√ / X</td>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.dimensions.map(rowItem => (
                  <tr key={rowItem.item}>
                    <td>{rowItem.item}</td>
                    {gaugeItems.map(g => (
                      <td key={g.id}>{g.result || '√'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {hardnessEnabled && (
          <div>
            <div className="qc-section-bar">{hardnessSectionNum}. {template.hardness?.title?.trim() || 'HARDNESS'}</div>
            {(template.hardness?.imageDataUrl || template.hardness?.subtitle?.trim()) && (
              <div style={{ border: '1px solid #000', borderBottom: 0, textAlign: 'center', padding: '3px 6px', background: '#fff' }}>
                {template.hardness?.imageDataUrl && (
                  <img
                    src={template.hardness.imageDataUrl}
                    alt="Hardness Diagram"
                    style={{ maxHeight: '92px', maxWidth: '100%', objectFit: 'contain', display: 'block', margin: '0 auto 2px' }}
                  />
                )}
                {template.hardness?.subtitle?.trim() && (
                  <div style={{ fontSize: '7.5pt', fontWeight: 600 }}>{template.hardness.subtitle}</div>
                )}
              </div>
            )}
            <table className="qc-data-table">
              <thead>
                <tr>
                  {data.hardnessGroups.map(g => (
                    <React.Fragment key={g.id}>
                      <th rowSpan={2} style={{ width: '6%' }}>S.N.</th>
                      <th>{template.hardness?.valueHeader?.trim() || 'Sertlik (HV)'}</th>
                      <th style={{ width: '6%' }}>Result</th>
                    </React.Fragment>
                  ))}
                </tr>
                <tr>
                  {data.hardnessGroups.map(g => (
                    <React.Fragment key={g.id}>
                      <td className="qc-yellow">{g.spec}</td>
                      <td className="qc-yellow">√ / X</td>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: Math.max(1, template.hardness?.sampleCount || 5) }, (_, rowIdx) => (
                  <tr key={rowIdx}>
                    {data.hardnessGroups.map(g => (
                      <React.Fragment key={g.id}>
                        <td style={{ fontWeight: 700 }}>{g.prefix}.{rowIdx + 1}</td>
                        <td>{fmtFixed(g.values[rowIdx] ?? 0, 2)}</td>
                        <td>√</td>
                      </React.Fragment>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(epvatEnabled || visualEnabled || leakEnabled) && (
        <div className={epvatEnabled && (visualEnabled || leakEnabled) ? 'qc-bottom-grid' : ''}>
          {epvatEnabled && (
          <div className="qc-col-stack">
            <div>
              <div className="qc-section-bar qc-section-light">{epvatSectionNum}. EPVAT</div>
              <table className="qc-data-table">
                <thead>
                  <tr>
                    <th style={{ width: '11%' }}>#</th>
                    <th>{template.epvat.pressureLabel?.trim() || 'Pressure - P1 (bar)'}</th>
                    <th>{template.epvat.velocityLabel?.trim() || 'Velocity (m/s)'}</th>
                    <th>{template.epvat.actionTimeLabel?.trim() || 'Action Time (ms)'}</th>
                    {data.extraEpvat.map(col => (
                      <th key={col.id}>{col.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.epvat.map((item, idx) => (
                    <tr key={item.item}>
                      <td>{item.item}</td>
                      <td>{fmtFixed(item.pressure, 1)}</td>
                      <td>{fmtFixed(item.velocity, 1)}</td>
                      <td>{fmtFixed(item.actionTime, 4)}</td>
                      {data.extraEpvat.map(col => (
                        <td key={col.id}>{fmtFixed(col.values[idx] ?? 0, col.decimals)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <table className="qc-data-table" style={{ marginTop: '6px' }}>
              <thead>
                <tr>
                  <th style={{ width: '11%' }}>#</th>
                  <th>{template.epvat.pressureLabel?.trim() || 'Pressure - P1 (bar)'}</th>
                  <th>{template.epvat.velocityLabel?.trim() || 'Velocity (m/s)'}</th>
                  <th>{template.epvat.actionTimeLabel?.trim() || 'Action Time (ms)'}</th>
                  {data.extraEpvat.map(col => (
                    <th key={col.id}>{col.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="qc-stat-lbl">Avg</td>
                  <td>{fmtFixed(data.stats.pressure.avg, 1)}</td>
                  <td>{fmtFixed(data.stats.velocity.avg, 1)}</td>
                  <td>{fmtFixed(data.stats.actionTime.avg, 4)}</td>
                  {data.extraEpvat.map(col => (
                    <td key={col.id}>{fmtFixed(col.stats.avg, col.decimals)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="qc-stat-lbl">SD</td>
                  <td>{fmtFixed(data.stats.pressure.sd, 2)}</td>
                  <td>{fmtFixed(data.stats.velocity.sd, 2)}</td>
                  <td>{fmtFixed(data.stats.actionTime.sd, 4)}</td>
                  {data.extraEpvat.map(col => (
                    <td key={col.id}>{fmtFixed(col.stats.sd, Math.max(2, col.decimals))}</td>
                  ))}
                </tr>
                <tr>
                  <td className="qc-stat-lbl">Max</td>
                  <td>{fmtFixed(data.stats.pressure.max, 1)}</td>
                  <td>{fmtFixed(data.stats.velocity.max, 1)}</td>
                  <td>{fmtFixed(data.stats.actionTime.max, 4)}</td>
                  {data.extraEpvat.map(col => (
                    <td key={col.id}>{fmtFixed(col.stats.max, col.decimals)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="qc-stat-lbl">Min</td>
                  <td>{fmtFixed(data.stats.pressure.min, 1)}</td>
                  <td>{fmtFixed(data.stats.velocity.min, 1)}</td>
                  <td>{fmtFixed(data.stats.actionTime.min, 4)}</td>
                  {data.extraEpvat.map(col => (
                    <td key={col.id}>{fmtFixed(col.stats.min, col.decimals)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="qc-stat-lbl">Delta</td>
                  <td>{fmtFixed(data.stats.pressure.delta, 1)}</td>
                  <td>{fmtFixed(data.stats.velocity.delta, 1)}</td>
                  <td>{fmtFixed(data.stats.actionTime.delta, 4)}</td>
                  {data.extraEpvat.map(col => (
                    <td key={col.id}>{fmtFixed(col.stats.delta, col.decimals)}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          )}

          {(visualEnabled || leakEnabled) && (
          <div className="qc-col-stack">
            {visualEnabled && (
            <div>
              <div className="qc-section-bar qc-section-light">{visualSectionNum}. VISUAL INSPECT</div>
              <table className="qc-data-table">
                <thead>
                  <tr>
                    <th rowSpan={2} style={{ width: '16%' }}>Item</th>
                    <th rowSpan={2} style={{ width: '64%' }}>Defect Types</th>
                    <th style={{ width: '20%' }}>Result</th>
                  </tr>
                  <tr className="qc-spec-row">
                    <td>√ / X</td>
                  </tr>
                </thead>
                <tbody>
                  {visualItems.map((item, idx) => (
                    <tr key={`${item.code}-${idx}`}>
                      <td>{item.code}</td>
                      <td className="qc-left">{item.label}</td>
                      <td>√</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            )}

            {leakEnabled && (
              <div style={{ marginTop: visualEnabled ? '6px' : '0' }}>
                <div className="qc-section-bar qc-section-light">{leakSectionTitle}</div>
                <table className="qc-data-table">
                  <thead>
                    <tr>
                      <th>{template.labels?.leakSampleQty?.trim() || 'Sample Qty'}</th>
                      <th>{template.labels?.leakOk?.trim() || 'Ok'}</th>
                      <th>{template.labels?.leakNok?.trim() || 'Nok'}</th>
                      <th>{template.labels?.leakResult?.trim() || 'Result √ / X'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{template.leakTest.sampleQty}</td>
                      <td>{template.leakTest.ok}</td>
                      <td>{template.leakTest.nok}</td>
                      <td>{leakPass ? '√' : 'X'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
          )}
        </div>
        )}
      </div>

      <table className="qc-sign-table">
        <tbody>
          <tr>
            <td>
              <div className="qc-sign-role">Controlled By</div>
              <div className="qc-sign-space">
                {template.controlledBySignature && (
                  <img src={template.controlledBySignature} alt="Controlled By Signature" className="qc-sign-img" />
                )}
              </div>
              <div className="qc-sign-name">{template.controlledByName || '—'}</div>
              <div className="qc-sign-title">{template.controlledByTitle || ''}</div>
            </td>
            <td>
              <div className="qc-sign-role">Approval By</div>
              <div className="qc-sign-space">
                {template.approvedBySignature && (
                  <img src={template.approvedBySignature} alt="Approval By Signature" className="qc-sign-img" />
                )}
              </div>
              <div className="qc-sign-name">{template.approvedByName || '—'}</div>
              <div className="qc-sign-title">{template.approvedByTitle || ''}</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const CERTIFICATE_PRINT_CSS = `
  @page { size: A4 portrait; margin: 7mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .qc-page { width: 100%; page-break-after: always; break-after: page; }
  .qc-page:last-child { page-break-after: auto; break-after: auto; }
  .qc-cert-page { min-height: 268mm; display: flex; flex-direction: column; justify-content: flex-start; gap: 6px; page-break-inside: avoid; break-inside: avoid; }
  .qc-cert-body { display: flex; flex-direction: column; justify-content: flex-start; gap: 7px; }
  .qc-header-table, .qc-info-table, .qc-data-table, .qc-sign-table, .qc-list-table { width: 100%; border-collapse: collapse; }
  .qc-header-table { flex-shrink: 0; }
  .qc-header-table td { border: 1px solid #000; padding: 3px 6px; font-size: 8.8pt; }
  .qc-logo-cell { width: 22%; text-align: center; vertical-align: middle; }
  .qc-logo { max-height: 44px; max-width: 112px; object-fit: contain; }
  .qc-header-table td.qc-title-cell { width: 46%; text-align: center; font-size: 18pt !important; font-weight: 800; letter-spacing: 0.6px; white-space: nowrap; }
  .qc-doc-label { width: 18%; font-weight: 600; font-size: 8pt; background: #f3f4f6; }
  .qc-doc-val { width: 14%; text-align: center; font-size: 8.5pt; }
  .qc-info-table { margin-top: 0; flex-shrink: 0; }
  .qc-info-table td { border: 1px solid #000; padding: 5px 8px; font-size: 9.8pt; }
  .qc-lbl { width: 18%; font-weight: 700; background: #f3f4f6; }
  .qc-val { width: 32%; font-weight: 600; }
  .qc-section-bar { border: 1px solid #000; border-bottom: 0; background: #f79646; padding: 4.5px 6px; font-size: 11.5pt; font-weight: 800; text-align: center; color: #000; }
  .qc-section-light { background: #f79646; }
  .qc-data-table th, .qc-data-table td { border: 1px solid #000; text-align: center; line-height: 1.18; }
  .qc-data-table th { font-weight: 700; background: #f8fafc; line-height: 1.12; }
  .qc-spec-row td { font-weight: 600; background: #fafafa; }
  .qc-left { text-align: left !important; padding-left: 6px !important; }
  .qc-stat-lbl { font-weight: 700; background: #f3f4f6; }
  .qc-bottom-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-items: start; }
  .qc-col-stack { display: flex; flex-direction: column; gap: 6px; }
  .qc-sign-table { margin-top: 8px; flex-shrink: 0; page-break-inside: avoid; break-inside: avoid; }
  .qc-sign-table td { width: 50%; border: 1px solid #000; padding: 5px 10px; text-align: center; vertical-align: top; }
  .qc-sign-role { font-size: 9pt; font-weight: 700; }
  .qc-sign-space { height: 30px; display: flex; align-items: center; justify-content: center; margin: 2px 0; }
  .qc-sign-img { max-height: 28px; max-width: 155px; object-fit: contain; }
  .qc-sign-name { font-size: 9.5pt; font-weight: 700; }
  .qc-sign-title { font-size: 8.5pt; color: #222; }
  /* Satır yoğunluğu: tablolar arası sıkı, tek A4 sayfasına garanti sığar */
  .qc-density-normal .qc-data-table th { padding: 3.2px 5px; font-size: 8.8pt; }
  .qc-density-normal .qc-data-table td { padding: 2.6px 5px; font-size: 8.8pt; }
  .qc-density-normal .qc-spec-row td { font-size: 8.2pt; padding: 2.6px 5px; }
  .qc-density-compact .qc-info-table td { padding: 2.5px 6px; font-size: 8.4pt; }
  .qc-density-compact .qc-section-bar { padding: 2.5px 6px; font-size: 9.2pt; }
  .qc-density-compact .qc-data-table th { padding: 2.5px 4px; font-size: 8pt; }
  .qc-density-compact .qc-data-table td { padding: 2px 4px; font-size: 8pt; }
  .qc-density-compact .qc-sign-space { height: 22px; }
  .qc-density-tight .qc-info-table td { padding: 2px 5px; font-size: 7.8pt; }
  .qc-density-tight .qc-section-bar { padding: 2px 5px; font-size: 8.6pt; }
  .qc-density-tight .qc-data-table th { padding: 1.8px 3px; font-size: 7.2pt; }
  .qc-density-tight .qc-data-table td { padding: 1.3px 3px; font-size: 7.2pt; }
  .qc-density-tight .qc-sign-space { height: 18px; }
  /* Certificate List Page */
  .qc-list-page { padding-top: 6mm; }
  .qc-list-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8mm; }
  .qc-list-logo { height: 48px; object-fit: contain; }
  .qc-list-title { margin: 0; font-size: 18pt; font-weight: 800; letter-spacing: 0.6px; text-align: center; }
  .qc-list-spacer { width: 110px; }
  .qc-list-table th, .qc-list-table td { border: 1.5px solid #000; text-align: center; }
  .qc-list-normal .qc-list-table th, .qc-list-normal .qc-list-table td { padding: 7px 8px; font-size: 11pt; }
  .qc-list-compact .qc-list-table th, .qc-list-compact .qc-list-table td { padding: 4.5px 6px; font-size: 9.5pt; }
  .qc-list-tight .qc-list-table th, .qc-list-tight .qc-list-table td { padding: 2.8px 5px; font-size: 8.5pt; }
  .qc-yellow { background: #ffc000 !important; font-weight: 800; }
  .qc-group-th { font-size: 12pt !important; padding: 7px 8px !important; }
`;

export function QualityCertificatesDialog({
  shipment,
  open,
  onOpenChange,
}: {
  shipment: Shipment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const [tab, setTab] = React.useState<'certificates' | 'values' | 'signers'>('certificates');
  const [editorSection, setEditorSection] = React.useState<'general' | 'dimensions' | 'epvat' | 'visual'>('general');
  const [templates, setTemplates] = React.useState<QualityCertificateTemplate[]>(DEFAULT_QUALITY_CERTIFICATE_TEMPLATES);
  const [signers, setSigners] = React.useState<QualityCertificateSigner[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = React.useState<string>(DEFAULT_QUALITY_CERTIFICATE_TEMPLATES[0].id);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [signaturePadSignerId, setSignaturePadSignerId] = React.useState<string | null>(null);

  // Basım sekmesindeki anlık override alanları
  const [startCertNumber, setStartCertNumber] = React.useState('QC-FFKK-9CRT-260001');
  const [productName, setProductName] = React.useState('9x19 mm Cartridge');
  const [grain, setGrain] = React.useState('115');
  const [techDraw, setTechDraw] = React.useState('100501-M18-001-R00');
  const [seedNonce, setSeedNonce] = React.useState(1);

  const rows = React.useMemo(() => (shipment ? buildShipmentCertificateRows(shipment) : []), [shipment]);
  const activeTemplate = React.useMemo(
    () => templates.find(t => t.id === selectedTemplateId) || templates[0] || DEFAULT_QUALITY_CERTIFICATE_TEMPLATES[0],
    [templates, selectedTemplateId]
  );

  const applyTemplateToPrintFields = React.useCallback((tpl: QualityCertificateTemplate, preserveStartCert = false) => {
    setProductName(tpl.productName);
    setGrain(tpl.grain);
    setTechDraw(tpl.techDrawNumber);
    if (!preserveStartCert) {
      const yearShort = String(new Date().getFullYear()).slice(-2);
      setStartCertNumber(`${tpl.certificatePrefix}${yearShort}0001`);
    }
  }, []);

  const handleStartCertChange = (value: string) => {
    setStartCertNumber(value);
    try {
      if (shipment?.id) window.localStorage.setItem(`qc-start-cert:${shipment.id}`, value);
      if (value.trim()) window.localStorage.setItem('qc-start-cert:last', value);
    } catch { /* yoksay */ }
  };

  const shipmentId = shipment?.id ?? null;
  const shipmentRef = React.useRef(shipment);
  shipmentRef.current = shipment;

  React.useEffect(() => {
    const currentShipment = shipmentRef.current;
    if (!open || !shipmentId || !currentShipment) return;
    let active = true;
    setLoading(true);
    let savedCert = '';
    try {
      savedCert = window.localStorage.getItem(`qc-start-cert:${shipmentId}`)
        || window.localStorage.getItem('qc-start-cert:last')
        || '';
    } catch { /* yoksay */ }
    loadQualityCertificateSettings().then(({ templates: loadedTemplates, signers: loadedSigners }) => {
      if (!active) return;
      setTemplates(loadedTemplates);
      setSigners(loadedSigners);
      const matched = matchTemplateForShipment(currentShipment, loadedTemplates);
      setSelectedTemplateId(matched.id);
      if (savedCert.trim()) {
        setStartCertNumber(savedCert);
        applyTemplateToPrintFields(matched, true);
      } else {
        applyTemplateToPrintFields(matched, false);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [open, shipmentId, applyTemplateToPrintFields]);

  const handleSelectTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const found = templates.find(t => t.id === templateId);
    if (found) applyTemplateToPrintFields(found, Boolean(startCertNumber.trim()));
  };

  const updateActiveTemplate = (updater: (prev: QualityCertificateTemplate) => QualityCertificateTemplate) => {
    setTemplates(prev => prev.map(tpl => (tpl.id === activeTemplate.id ? updater(tpl) : tpl)));
  };

  const updateNumberField = (path: string, raw: string) => {
    const parsed = Number(raw.replace(',', '.'));
    if (!Number.isFinite(parsed)) return;
    updateActiveTemplate(prev => {
      if (path === 'fullLength.min') return { ...prev, dimensions: { ...prev.dimensions, fullLength: { ...prev.dimensions.fullLength, min: parsed } } };
      if (path === 'fullLength.max') return { ...prev, dimensions: { ...prev.dimensions, fullLength: { ...prev.dimensions.fullLength, max: parsed } } };
      if (path === 'cartridgeWeight.min') return { ...prev, dimensions: { ...prev.dimensions, cartridgeWeight: { ...prev.dimensions.cartridgeWeight, min: parsed } } };
      if (path === 'cartridgeWeight.max') return { ...prev, dimensions: { ...prev.dimensions, cartridgeWeight: { ...prev.dimensions.cartridgeWeight, max: parsed } } };
      if (path === 'bulletExtForce.min') return { ...prev, dimensions: { ...prev.dimensions, bulletExtForce: { ...prev.dimensions.bulletExtForce, min: parsed } } };
      if (path === 'bulletExtForce.max') return { ...prev, dimensions: { ...prev.dimensions, bulletExtForce: { ...prev.dimensions.bulletExtForce, max: parsed } } };
      if (path === 'pressure.min') return { ...prev, epvat: { ...prev.epvat, pressure: { ...prev.epvat.pressure, min: parsed } } };
      if (path === 'pressure.max') return { ...prev, epvat: { ...prev.epvat, pressure: { ...prev.epvat.pressure, max: parsed } } };
      if (path === 'velocity.min') return { ...prev, epvat: { ...prev.epvat, velocity: { ...prev.epvat.velocity, min: parsed } } };
      if (path === 'velocity.max') return { ...prev, epvat: { ...prev.epvat, velocity: { ...prev.epvat.velocity, max: parsed } } };
      if (path === 'actionTime.min') return { ...prev, epvat: { ...prev.epvat, actionTime: { ...prev.epvat.actionTime, min: parsed } } };
      if (path === 'actionTime.max') return { ...prev, epvat: { ...prev.epvat, actionTime: { ...prev.epvat.actionTime, max: parsed } } };
      if (path === 'leak.sampleQty') return { ...prev, leakTest: { ...prev.leakTest, sampleQty: Math.max(1, Math.floor(parsed)) } };
      if (path === 'leak.ok') return { ...prev, leakTest: { ...prev.leakTest, ok: Math.max(0, Math.floor(parsed)) } };
      if (path === 'leak.nok') return { ...prev, leakTest: { ...prev.leakTest, nok: Math.max(0, Math.floor(parsed)) } };
      if (path === 'sampleQuantity') return { ...prev, sampleQuantity: Math.max(1, Math.min(20, Math.floor(parsed))) };
      return prev;
    });
  };

  const handleCreateTemplate = (duplicateCurrent = false) => {
    const newId = `tpl-${Date.now()}`;
    const base = duplicateCurrent ? activeTemplate : DEFAULT_QUALITY_CERTIFICATE_TEMPLATES[0];
    const next: QualityCertificateTemplate = {
      ...base,
      id: newId,
      name: duplicateCurrent ? `${base.name} (Kopya)` : `Yeni Şablon ${templates.length + 1}`,
      controlledBySignerId: duplicateCurrent ? base.controlledBySignerId : undefined,
      controlledByName: duplicateCurrent ? base.controlledByName : '',
      controlledByTitle: duplicateCurrent ? base.controlledByTitle : '',
      controlledBySignature: duplicateCurrent ? base.controlledBySignature : undefined,
      approvedBySignerId: duplicateCurrent ? base.approvedBySignerId : undefined,
      approvedByName: duplicateCurrent ? base.approvedByName : '',
      approvedByTitle: duplicateCurrent ? base.approvedByTitle : '',
      approvedBySignature: duplicateCurrent ? base.approvedBySignature : undefined,
      dimensions: {
        ...base.dimensions,
        fullLength: { ...base.dimensions.fullLength },
        cartridgeWeight: { ...base.dimensions.cartridgeWeight },
        bulletExtForce: { ...base.dimensions.bulletExtForce },
      },
      epvat: {
        pressure: { ...base.epvat.pressure },
        velocity: { ...base.epvat.velocity },
        actionTime: { ...base.epvat.actionTime },
      },
      leakTest: { ...base.leakTest },
    };
    setTemplates(prev => [...prev, next]);
    setSelectedTemplateId(newId);
    applyTemplateToPrintFields(next);
  };

  const handleDeleteTemplate = async () => {
    if (templates.length <= 1) return;
    const remaining = templates.filter(t => t.id !== activeTemplate.id);
    setTemplates(remaining);
    setSelectedTemplateId(remaining[0].id);
    applyTemplateToPrintFields(remaining[0]);
    try {
      await saveQualityCertificateSettings(remaining, signers);
      setDeleteConfirmOpen(false);
      toast({ title: 'Şablon silindi' });
    } catch (error) {
      toast({ title: 'Silinemedi', description: error instanceof Error ? error.message : 'Şablon silinemedi.', variant: 'destructive' });
    }
  };

  const handleAddSigner = () => {
    const newSigner: QualityCertificateSigner = {
      id: `signer-${Date.now()}`,
      name: '',
      title: '',
    };
    setSigners(prev => [...prev, newSigner]);
  };

  const handleUpdateSigner = (id: string, patch: Partial<QualityCertificateSigner>) => {
    setSigners(prev => prev.map(s => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleRemoveSigner = (id: string) => {
    setSigners(prev => prev.filter(s => s.id !== id));
    setTemplates(prev => prev.map(tpl => ({
      ...tpl,
      ...(tpl.controlledBySignerId === id ? { controlledBySignerId: undefined } : {}),
      ...(tpl.approvedBySignerId === id ? { approvedBySignerId: undefined } : {}),
    })));
  };

  const handleSelectTemplateSigner = (role: 'controlled' | 'approved', signerId: string) => {
    const found = signerId === '__none__' ? undefined : signers.find(s => s.id === signerId);
    updateActiveTemplate(prev => {
      if (role === 'controlled') {
        return {
          ...prev,
          controlledBySignerId: found?.id,
          controlledByName: found?.name || '',
          controlledByTitle: found?.title || '',
          controlledBySignature: found?.signature,
        };
      }
      return {
        ...prev,
        approvedBySignerId: found?.id,
        approvedByName: found?.name || '',
        approvedByTitle: found?.title || '',
        approvedBySignature: found?.signature,
      };
    });
  };

  const handleSaveTemplates = async (successTitle = 'Şablonlar kaydedildi') => {
    if (!activeTemplate.name.trim()) {
      toast({ title: 'Şablon adı boş olamaz', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      await saveQualityCertificateSettings(templates, signers);
      applyTemplateToPrintFields(activeTemplate);
      toast({ title: successTitle, description: 'Şablonlar ve Kontrol/Onay Havuzu kaydedildi.' });
    } catch (error) {
      toast({ title: 'Kaydedilemedi', description: error instanceof Error ? error.message : 'Ayarlar kaydedilemedi.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const openPrintWindow = (title: string, markup: string) => {
    const printWindow = window.open('', '_blank', 'width=960,height=900');
    if (!printWindow) {
      toast({ title: 'Yazdırma penceresi açılamadı', description: 'Tarayıcı açılır pencere engelini kontrol edin.', variant: 'destructive' });
      return;
    }
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>${title}</title><style>${CERTIFICATE_PRINT_CSS}</style></head><body>${markup}<script>window.onload=()=>{setTimeout(()=>{window.print();},250);}<\/script></body></html>`);
    printWindow.document.close();
  };

  const makeCtx = (): CertificatePrintContext => {
    const resolved = resolveTemplateSigners(activeTemplate, signers);
    return {
      shipment: shipment!,
      template: { ...activeTemplate, ...resolved },
      productName: productName.trim() || activeTemplate.productName,
      grain: grain.trim() || activeTemplate.grain,
      techDraw: techDraw.trim(),
      startCertificateNumber: startCertNumber.trim(),
      seedNonce,
      logoUrl: `${window.location.origin}/MEDEF_LOGO.png`,
    };
  };

  const printAllWithList = () => {
    if (!shipment || !rows.length) return;
    const ctx = makeCtx();
    const markup = renderToStaticMarkup(
      <>
        <QualityCertificateListPage rows={rows} ctx={ctx} />
        {rows.map((row, index) => (
          <QualityCertificateSheetPage
            key={row.id}
            row={row}
            certificateNumber={incrementCertificateNumber(ctx.startCertificateNumber, index)}
            ctx={ctx}
          />
        ))}
      </>
    );
    openPrintWindow('Quality Certificate', markup);
  };

  const printOnlyList = () => {
    if (!shipment || !rows.length) return;
    const ctx = makeCtx();
    const markup = renderToStaticMarkup(<QualityCertificateListPage rows={rows} ctx={ctx} />);
    openPrintWindow('Quality Certificate', markup);
  };

  const printSingleLot = (row: CertificateLotRow, index: number) => {
    if (!shipment) return;
    const ctx = makeCtx();
    const certNo = incrementCertificateNumber(ctx.startCertificateNumber, index);
    const markup = renderToStaticMarkup(<QualityCertificateSheetPage row={row} certificateNumber={certNo} ctx={ctx} />);
    openPrintWindow('Quality Certificate', markup);
  };

  if (!shipment) return null;

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-5xl flex-col gap-3 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Award className="h-5 w-5 text-primary" />
            Kalite Sertifikaları · İE {shipment.workOrderNumber}
          </DialogTitle>
          <DialogDescription>
            Ürün/kalibre şablonu seçerek lot bazlı A4 kalite sertifikası ve sertifika listesi oluşturun veya yeni şablon tanımlayın.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex min-h-[260px] items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
        ) : (
          <Tabs value={tab} onValueChange={v => setTab(v as 'certificates' | 'values' | 'signers')} className="flex min-h-0 flex-1 flex-col gap-3">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="certificates" className="gap-1.5 text-xs sm:text-sm"><FileText className="h-4 w-4 shrink-0" /><span className="truncate">Sertifikalar ({rows.length} Lot)</span></TabsTrigger>
              <TabsTrigger value="values" className="gap-1.5 text-xs sm:text-sm"><Settings2 className="h-4 w-4 shrink-0" /><span className="truncate">Şablonlar &amp; Kalite Değerleri ({templates.length})</span></TabsTrigger>
              <TabsTrigger value="signers" className="gap-1.5 text-xs sm:text-sm"><Users className="h-4 w-4 shrink-0" /><span className="truncate">Kontrol &amp; Onay Havuzu ({signers.length})</span></TabsTrigger>
            </TabsList>

            <TabsContent value="certificates" className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
              <div className="grid gap-3 rounded-xl border bg-muted/20 p-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-1 sm:col-span-2 lg:col-span-1">
                  <Label className="text-xs font-semibold text-primary">Kalite Şablonu *</Label>
                  <Select value={activeTemplate.id} onValueChange={handleSelectTemplate}>
                    <SelectTrigger className="h-9 bg-background text-xs font-medium">
                      <SelectValue placeholder="Şablon seçin" />
                    </SelectTrigger>
                    <SelectContent>
                      {templates.map(tpl => (
                        <SelectItem key={tpl.id} value={tpl.id}>
                          {tpl.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Başlangıç Sertifika No</Label>
                  <Input className="h-9 font-mono text-xs" value={startCertNumber} onChange={e => handleStartCertChange(e.target.value)} placeholder="QC-FFKK-9CRT-260060" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Ürün Adı</Label>
                  <Input className="h-9 text-xs" value={productName} onChange={e => setProductName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Grain</Label>
                  <Input className="h-9 font-mono text-xs" value={grain} onChange={e => setGrain(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Tech. Draw. #</Label>
                  <Input className="h-9 font-mono text-xs" value={techDraw} onChange={e => setTechDraw(e.target.value)} />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/10 px-3 py-2 text-[11px] text-muted-foreground">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>Boy: <strong className="text-foreground">{activeTemplate.dimensions.fullLength.min}–{activeTemplate.dimensions.fullLength.max}</strong></span>
                  <span>Ağırlık: <strong className="text-foreground">{activeTemplate.dimensions.cartridgeWeight.min}–{activeTemplate.dimensions.cartridgeWeight.max}</strong></span>
                  <span>Basınç: <strong className="text-foreground">{activeTemplate.epvat.pressure.min}–{activeTemplate.epvat.pressure.max}</strong></span>
                  <span>Hız: <strong className="text-foreground">{activeTemplate.epvat.velocity.min}–{activeTemplate.epvat.velocity.max}</strong></span>
                  <span>Controlled: <strong className="text-foreground">{activeTemplate.controlledByName}</strong></span>
                  <span>Approval: <strong className="text-foreground">{activeTemplate.approvedByName}</strong></span>
                </div>
                <Button type="button" size="sm" variant="link" className="h-auto p-0 text-xs" onClick={() => setTab('values')}>
                  Şablonu Düzenle
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setSeedNonce(n => n + 1)}>
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Ölçümleri Yenile
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={!rows.length} onClick={printOnlyList}>
                  <FileText className="mr-1.5 h-3.5 w-3.5" />Sadece Liste (A4)
                </Button>
                <Button type="button" size="sm" disabled={!rows.length} onClick={printAllWithList}>
                  <Printer className="mr-1.5 h-3.5 w-3.5" />Tümünü PDF Yazdır
                </Button>
              </div>

              {rows.length === 0 ? (
                <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">
                  Bu sevkiyatta henüz lot bulunmuyor.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-muted/40 text-[11px] text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Certificate #</th>
                        <th className="px-3 py-2 font-semibold">Lot #</th>
                        <th className="px-3 py-2 font-semibold">Grain</th>
                        <th className="px-3 py-2 text-right font-semibold">Qty (pcs)</th>
                        <th className="px-3 py-2 text-center font-semibold">Pallet</th>
                        <th className="px-3 py-2 text-right font-semibold">Tekli Çıktı</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {rows.map((row, index) => {
                        const certNo = incrementCertificateNumber(startCertNumber, index);
                        return (
                          <tr key={row.id} className="hover:bg-muted/20">
                            <td className="px-3 py-2 font-mono font-semibold text-primary">{certNo}</td>
                            <td className="px-3 py-2 font-mono font-medium">{row.lotNumber}</td>
                            <td className="px-3 py-2"><Badge variant="outline" className="font-mono text-[11px]">{grain}</Badge></td>
                            <td className="px-3 py-2 text-right tabular-nums font-medium">{row.quantity.toLocaleString('tr-TR')}</td>
                            <td className="px-3 py-2 text-center tabular-nums">{row.palletLabel}</td>
                            <td className="px-3 py-2 text-right">
                              <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => printSingleLot(row, index)}>
                                <Printer className="mr-1 h-3 w-3" />A4 PDF
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="values" className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
              <div className="sticky top-0 z-10 space-y-2 rounded-xl border bg-background/95 p-2.5 shadow-sm backdrop-blur">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {templates.map(tpl => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleSelectTemplate(tpl.id)}
                        className={cn(
                          'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                          tpl.id === activeTemplate.id
                            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                            : 'bg-background hover:bg-muted'
                        )}
                      >
                        {tpl.name}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => handleCreateTemplate(false)}>
                      <Plus className="mr-1 h-3.5 w-3.5" />Yeni
                    </Button>
                    <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => handleCreateTemplate(true)}>
                      <Copy className="mr-1 h-3.5 w-3.5" />Kopyala
                    </Button>
                    {templates.length > 1 && (
                      <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs text-destructive hover:text-destructive" onClick={() => setDeleteConfirmOpen(true)} title="Seçili şablonu sil">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button type="button" size="sm" className="h-8 text-xs" onClick={() => handleSaveTemplates()} disabled={saving}>
                      {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                      Kaydet
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                  <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
                    {([
                      { id: 'general', label: '1. Genel & Doküman', active: true },
                      { id: 'dimensions', label: '2. Ölçüler & Mastarlar', active: activeTemplate.dimensions.enabled !== false || activeTemplate.gauges?.enabled === true },
                      { id: 'epvat', label: '3. EPVAT & Sertlik', active: activeTemplate.epvat.enabled !== false || activeTemplate.hardness?.enabled === true },
                      { id: 'visual', label: '4. Görsel & Sızdırmazlık', active: activeTemplate.visualInspectEnabled !== false || activeTemplate.leakTest.enabled !== false },
                    ] as const).map(sec => (
                      <Button
                        key={sec.id}
                        type="button"
                        size="sm"
                        variant={editorSection === sec.id ? 'secondary' : 'ghost'}
                        className={cn(
                          'h-7 justify-start gap-1.5 px-2.5 text-xs',
                          editorSection === sec.id && 'border border-primary/30 bg-primary/10 font-semibold text-primary'
                        )}
                        onClick={() => setEditorSection(sec.id)}
                      >
                        <span className={cn('h-1.5 w-1.5 rounded-full', sec.active ? 'bg-emerald-500' : 'bg-slate-300')} />
                        {sec.label}
                      </Button>
                    ))}
                  </div>
                  <div className="hidden flex-wrap items-center gap-1 text-[10px] text-muted-foreground lg:flex">
                    <span>Aktif PDF:</span>
                    {[
                      activeTemplate.dimensions.enabled !== false && 'Dimensions',
                      activeTemplate.gauges?.enabled === true && (activeTemplate.gauges.title?.trim() || 'GAUGES'),
                      activeTemplate.hardness?.enabled === true && (activeTemplate.hardness.title?.trim() || 'HARDNESS'),
                      activeTemplate.epvat.enabled !== false && 'EPVAT',
                      activeTemplate.visualInspectEnabled !== false && 'Visual',
                      activeTemplate.leakTest.enabled !== false && 'Leak',
                    ].filter(Boolean).map((name, i) => (
                      <Badge key={`${name}-${i}`} variant="outline" className="h-5 px-1.5 text-[10px] font-medium">
                        {i + 1}. {name}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>

              {editorSection === 'general' && (
              <div className="grid gap-3 rounded-xl border p-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Şablon Adı *</Label>
                  <Input className="h-9 text-xs font-medium" value={activeTemplate.name} onChange={e => updateActiveTemplate(prev => ({ ...prev, name: e.target.value }))} placeholder="Örn. 9x19mm 115 Grain" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Ürün Adı (Sertifikada)</Label>
                  <Input className="h-9 text-xs" value={activeTemplate.productName} onChange={e => updateActiveTemplate(prev => ({ ...prev, productName: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Tech. Draw. #</Label>
                  <Input className="h-9 font-mono text-xs" value={activeTemplate.techDrawNumber} onChange={e => updateActiveTemplate(prev => ({ ...prev, techDrawNumber: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Grain (Başlık / Değer)</Label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Input
                      className="h-9 text-xs font-medium text-muted-foreground"
                      value={activeTemplate.labels?.grain ?? 'Grain'}
                      onChange={e => updateActiveTemplate(prev => ({ ...prev, labels: { ...prev.labels, grain: e.target.value } }))}
                      placeholder="Grain"
                    />
                    <Input
                      className="h-9 font-mono text-xs"
                      value={activeTemplate.grain}
                      onChange={e => updateActiveTemplate(prev => ({ ...prev, grain: e.target.value }))}
                      placeholder="115"
                    />
                  </div>
                </div>
                <div className="space-y-1 sm:col-span-2 lg:col-span-2">
                  <Label className="text-xs">Sample Quantity (Başlık / Raporda Yazacak Değer)</Label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Input
                      className="h-9 text-xs font-medium text-muted-foreground"
                      value={activeTemplate.labels?.sampleQuantity ?? 'Sample Quantity'}
                      onChange={e => updateActiveTemplate(prev => ({ ...prev, labels: { ...prev.labels, sampleQuantity: e.target.value } }))}
                      placeholder="Sample Quantity"
                    />
                    <Input
                      className="h-9 text-xs"
                      value={activeTemplate.sampleQuantityText ?? ''}
                      onChange={e => updateActiveTemplate(prev => ({ ...prev, sampleQuantityText: e.target.value }))}
                      placeholder={`${activeTemplate.sampleQuantity} pcs`}
                    />
                  </div>
                </div>
                <div className="space-y-2 border-t pt-2.5 sm:col-span-2 lg:col-span-4">
                  <span className="text-xs font-semibold text-muted-foreground">Üst Bilgi Tablosu Ek Alanları (İsteğe Bağlı — En Fazla 2 Alan)</span>
                  <div className="grid gap-2 md:grid-cols-2">
                    {([0, 1] as const).map(idx => {
                      const field = activeTemplate.extraInfoFields?.[idx] || { enabled: false, label: '', value: '' };
                      const updateExtra = (patch: Partial<typeof field>) => {
                        updateActiveTemplate(prev => {
                          const current: [typeof field, typeof field] = [
                            prev.extraInfoFields?.[0] || { enabled: false, label: '', value: '' },
                            prev.extraInfoFields?.[1] || { enabled: false, label: '', value: '' },
                          ];
                          current[idx] = { ...current[idx], ...patch };
                          return { ...prev, extraInfoFields: current };
                        });
                      };
                      return (
                        <div key={idx} className="space-y-1.5 rounded-lg border bg-muted/15 p-2.5">
                          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-primary"
                              checked={field.enabled}
                              onChange={e => updateExtra({ enabled: e.target.checked })}
                            />
                            {idx + 1}. Ek Bilgi Alanını Raporda Göster
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <Input
                              className="h-8 text-xs"
                              disabled={!field.enabled}
                              value={field.label}
                              onChange={e => updateExtra({ label: e.target.value })}
                              placeholder="Başlık (örn. Headstamp)"
                            />
                            <Input
                              className="h-8 text-xs"
                              disabled={!field.enabled}
                              value={field.value}
                              onChange={e => updateExtra({ value: e.target.value })}
                              placeholder="Değer (örn. VNM 9x19)"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
              )}

              {editorSection === 'dimensions' && (
                <div className="space-y-3">
                <div className="space-y-2.5 rounded-xl border p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={activeTemplate.dimensions.enabled !== false}
                        onChange={e => updateActiveTemplate(prev => ({ ...prev, dimensions: { ...prev.dimensions, enabled: e.target.checked } }))}
                      />
                      1. Dimensions
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      disabled={activeTemplate.dimensions.enabled === false}
                      onClick={() => updateActiveTemplate(prev => ({
                        ...prev,
                        dimensions: {
                          ...prev.dimensions,
                          extraColumns: [
                            ...(prev.dimensions.extraColumns || []),
                            { id: `dim-${Date.now()}`, label: 'Yeni Ölçü (mm)', spec: '', min: 0, max: 10, decimals: 2 },
                          ],
                        },
                      }))}
                    >
                      <Plus className="mr-1 h-3 w-3" />Değer Ekle
                    </Button>
                  </div>
                  <div className="grid grid-cols-[1fr_160px_84px_84px_32px] items-center gap-2 text-[11px] font-medium text-muted-foreground">
                    <span>Başlık</span>
                    <span>Spec Yazısı</span>
                    <span className="text-center">Min</span>
                    <span className="text-center">Max</span>
                    <span />
                  </div>
                  <div className="grid grid-cols-[1fr_160px_84px_84px_32px] items-center gap-2">
                    <Input className="h-8 text-xs font-medium" value={activeTemplate.dimensions.fullLengthLabel ?? 'Full Lenght'} placeholder="Full Lenght" onChange={e => updateActiveTemplate(prev => ({ ...prev, dimensions: { ...prev.dimensions, fullLengthLabel: e.target.value } }))} />
                    <Input className="h-8 text-xs" value={activeTemplate.dimensions.fullLengthSpec || ''} placeholder="28.89 - 29.69" onChange={e => updateActiveTemplate(prev => ({ ...prev, dimensions: { ...prev.dimensions, fullLengthSpec: e.target.value } }))} />
                    <Input type="number" step="0.01" className="h-8 px-2 text-xs" value={activeTemplate.dimensions.fullLength.min} onChange={e => updateNumberField('fullLength.min', e.target.value)} />
                    <Input type="number" step="0.01" className="h-8 px-2 text-xs" value={activeTemplate.dimensions.fullLength.max} onChange={e => updateNumberField('fullLength.max', e.target.value)} />
                    <span />
                  </div>
                  <div className="grid grid-cols-[1fr_160px_84px_84px_32px] items-center gap-2">
                    <Input className="h-8 text-xs font-medium" value={activeTemplate.dimensions.cartridgeWeightLabel ?? 'Cartridge Weight'} placeholder="Cartridge Weight" onChange={e => updateActiveTemplate(prev => ({ ...prev, dimensions: { ...prev.dimensions, cartridgeWeightLabel: e.target.value } }))} />
                    <Input className="h-8 text-xs" value={activeTemplate.dimensions.cartridgeWeightSpec} placeholder="≈ 12.5" onChange={e => updateActiveTemplate(prev => ({ ...prev, dimensions: { ...prev.dimensions, cartridgeWeightSpec: e.target.value } }))} />
                    <Input type="number" step="0.01" className="h-8 px-2 text-xs" value={activeTemplate.dimensions.cartridgeWeight.min} onChange={e => updateNumberField('cartridgeWeight.min', e.target.value)} />
                    <Input type="number" step="0.01" className="h-8 px-2 text-xs" value={activeTemplate.dimensions.cartridgeWeight.max} onChange={e => updateNumberField('cartridgeWeight.max', e.target.value)} />
                    <span />
                  </div>
                  <div className="grid grid-cols-[1fr_160px_84px_84px_32px] items-center gap-2">
                    <Input className="h-8 text-xs font-medium" value={activeTemplate.dimensions.bulletExtForceLabel ?? 'Bullet Ext. Force'} placeholder="Bullet Ext. Force" onChange={e => updateActiveTemplate(prev => ({ ...prev, dimensions: { ...prev.dimensions, bulletExtForceLabel: e.target.value } }))} />
                    <Input className="h-8 text-xs" value={activeTemplate.dimensions.bulletExtForceSpec} placeholder="Min. 200 N" onChange={e => updateActiveTemplate(prev => ({ ...prev, dimensions: { ...prev.dimensions, bulletExtForceSpec: e.target.value } }))} />
                    <Input type="number" step="0.01" className="h-8 px-2 text-xs" value={activeTemplate.dimensions.bulletExtForce.min} onChange={e => updateNumberField('bulletExtForce.min', e.target.value)} />
                    <Input type="number" step="0.01" className="h-8 px-2 text-xs" value={activeTemplate.dimensions.bulletExtForce.max} onChange={e => updateNumberField('bulletExtForce.max', e.target.value)} />
                    <span />
                  </div>
                  {(activeTemplate.dimensions.extraColumns || []).map(col => {
                    const updateExtraDim = (patch: Partial<typeof col>) => {
                      updateActiveTemplate(prev => ({
                        ...prev,
                        dimensions: {
                          ...prev.dimensions,
                          extraColumns: (prev.dimensions.extraColumns || []).map(c => (c.id === col.id ? { ...c, ...patch } : c)),
                        },
                      }));
                    };
                    return (
                      <div key={col.id} className="grid grid-cols-[1fr_160px_84px_84px_32px] items-center gap-2">
                        <Input className="h-8 text-xs font-medium" value={col.label} placeholder="Ölçü Başlığı" onChange={e => updateExtraDim({ label: e.target.value })} />
                        <Input className="h-8 text-xs" value={col.spec} placeholder="Spec" onChange={e => updateExtraDim({ spec: e.target.value })} />
                        <Input type="number" step="0.01" className="h-8 px-2 text-xs" value={col.min} onChange={e => { const n = Number(e.target.value.replace(',', '.')); if (Number.isFinite(n)) updateExtraDim({ min: n }); }} />
                        <Input type="number" step="0.01" className="h-8 px-2 text-xs" value={col.max} onChange={e => { const n = Number(e.target.value.replace(',', '.')); if (Number.isFinite(n)) updateExtraDim({ max: n }); }} />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          title="Ölçüyü sil"
                          onClick={() => updateActiveTemplate(prev => ({
                            ...prev,
                            dimensions: {
                              ...prev.dimensions,
                              extraColumns: (prev.dimensions.extraColumns || []).filter(c => c.id !== col.id),
                            },
                          }))}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    );
                  })}
                  <div className="grid grid-cols-2 gap-2 border-t pt-2">
                    <div className="space-y-1">
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 accent-primary"
                          checked={activeTemplate.dimensions.fullFormGaugeEnabled !== false}
                          onChange={e => updateActiveTemplate(prev => ({ ...prev, dimensions: { ...prev.dimensions, fullFormGaugeEnabled: e.target.checked } }))}
                        />
                        1. Mastar (Raporda Göster)
                      </label>
                      <Input
                        className="h-8 text-xs"
                        disabled={activeTemplate.dimensions.fullFormGaugeEnabled === false}
                        value={activeTemplate.dimensions.fullFormGaugeLabel ?? 'FULL FORM GAUGE'}
                        onChange={e => updateActiveTemplate(prev => ({ ...prev, dimensions: { ...prev.dimensions, fullFormGaugeLabel: e.target.value } }))}
                        placeholder="FULL FORM GAUGE"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 accent-primary"
                          checked={activeTemplate.dimensions.fullLengthGaugeEnabled !== false}
                          onChange={e => updateActiveTemplate(prev => ({ ...prev, dimensions: { ...prev.dimensions, fullLengthGaugeEnabled: e.target.checked } }))}
                        />
                        2. Mastar (Raporda Göster)
                      </label>
                      <Input
                        className="h-8 text-xs"
                        disabled={activeTemplate.dimensions.fullLengthGaugeEnabled === false}
                        value={activeTemplate.dimensions.fullLengthGaugeLabel ?? 'FULL LENGHT GAUGE'}
                        onChange={e => updateActiveTemplate(prev => ({ ...prev, dimensions: { ...prev.dimensions, fullLengthGaugeLabel: e.target.value } }))}
                        placeholder="FULL LENGHT GAUGE"
                      />
                    </div>
                  </div>
                </div>
                </div>
              )}

              {editorSection === 'epvat' && (
                <div className="space-y-3">
                <div className="space-y-2.5 rounded-xl border p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={activeTemplate.epvat.enabled !== false}
                        onChange={e => updateActiveTemplate(prev => ({ ...prev, epvat: { ...prev.epvat, enabled: e.target.checked } }))}
                      />
                      EPVAT (Başlık / Min / Max)
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      disabled={activeTemplate.epvat.enabled === false}
                      onClick={() => updateActiveTemplate(prev => ({
                        ...prev,
                        epvat: {
                          ...prev.epvat,
                          extraColumns: [
                            ...(prev.epvat.extraColumns || []),
                            { id: `epv-${Date.now()}`, label: 'Yeni Değer', min: 0, max: 100, decimals: 2 },
                          ],
                        },
                      }))}
                    >
                      <Plus className="mr-1 h-3 w-3" />Değer Ekle
                    </Button>
                  </div>
                  <div className="grid grid-cols-[1fr_84px_84px] items-center gap-2 text-[11px] text-muted-foreground">
                    <span>Başlık</span>
                    <span className="text-center">Min</span>
                    <span className="text-center">Max</span>
                  </div>
                  <EditableRangeRow
                    label={activeTemplate.epvat.pressureLabel ?? 'Pressure - P1 (bar)'}
                    placeholder="Pressure - P1 (bar)"
                    onLabel={value => updateActiveTemplate(prev => ({ ...prev, epvat: { ...prev.epvat, pressureLabel: value } }))}
                    min={activeTemplate.epvat.pressure.min}
                    max={activeTemplate.epvat.pressure.max}
                    step="1"
                    onMin={v => updateNumberField('pressure.min', v)}
                    onMax={v => updateNumberField('pressure.max', v)}
                  />
                  <EditableRangeRow
                    label={activeTemplate.epvat.velocityLabel ?? 'Velocity (m/s)'}
                    placeholder="Velocity (m/s)"
                    onLabel={value => updateActiveTemplate(prev => ({ ...prev, epvat: { ...prev.epvat, velocityLabel: value } }))}
                    min={activeTemplate.epvat.velocity.min}
                    max={activeTemplate.epvat.velocity.max}
                    step="0.5"
                    onMin={v => updateNumberField('velocity.min', v)}
                    onMax={v => updateNumberField('velocity.max', v)}
                  />
                  <EditableRangeRow
                    label={activeTemplate.epvat.actionTimeLabel ?? 'Action Time (ms)'}
                    placeholder="Action Time (ms)"
                    onLabel={value => updateActiveTemplate(prev => ({ ...prev, epvat: { ...prev.epvat, actionTimeLabel: value } }))}
                    min={activeTemplate.epvat.actionTime.min}
                    max={activeTemplate.epvat.actionTime.max}
                    step="0.01"
                    onMin={v => updateNumberField('actionTime.min', v)}
                    onMax={v => updateNumberField('actionTime.max', v)}
                  />
                  {(activeTemplate.epvat.extraColumns || []).map(col => (
                    <div key={col.id} className="grid grid-cols-[1fr_76px_76px_30px] items-center gap-1.5">
                      <Input
                        className="h-8 text-xs font-medium"
                        value={col.label}
                        placeholder="Sütun başlığı"
                        onChange={e => updateActiveTemplate(prev => ({
                          ...prev,
                          epvat: {
                            ...prev.epvat,
                            extraColumns: (prev.epvat.extraColumns || []).map(c => c.id === col.id ? { ...c, label: e.target.value } : c),
                          },
                        }))}
                      />
                      <Input
                        type="number"
                        step="any"
                        className="h-8 text-xs"
                        value={col.min}
                        onChange={e => {
                          const parsed = Number(e.target.value.replace(',', '.'));
                          if (!Number.isFinite(parsed)) return;
                          updateActiveTemplate(prev => ({
                            ...prev,
                            epvat: {
                              ...prev.epvat,
                              extraColumns: (prev.epvat.extraColumns || []).map(c => c.id === col.id ? { ...c, min: parsed } : c),
                            },
                          }));
                        }}
                      />
                      <Input
                        type="number"
                        step="any"
                        className="h-8 text-xs"
                        value={col.max}
                        onChange={e => {
                          const parsed = Number(e.target.value.replace(',', '.'));
                          if (!Number.isFinite(parsed)) return;
                          updateActiveTemplate(prev => ({
                            ...prev,
                            epvat: {
                              ...prev.epvat,
                              extraColumns: (prev.epvat.extraColumns || []).map(c => c.id === col.id ? { ...c, max: parsed } : c),
                            },
                          }));
                        }}
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => updateActiveTemplate(prev => ({
                          ...prev,
                          epvat: {
                            ...prev.epvat,
                            extraColumns: (prev.epvat.extraColumns || []).filter(c => c.id !== col.id),
                          },
                        }))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
                </div>
              )}

              {editorSection === 'visual' && (
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-2.5 rounded-xl border p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-primary"
                          checked={activeTemplate.visualInspectEnabled !== false}
                          onChange={e => updateActiveTemplate(prev => ({ ...prev, visualInspectEnabled: e.target.checked }))}
                        />
                        <span>Visual Inspect ({(activeTemplate.visualDefects?.length ? activeTemplate.visualDefects : VISUAL_DEFECT_ITEMS).length} madde)</span>
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        disabled={activeTemplate.visualInspectEnabled === false}
                        onClick={() => {
                          const current = activeTemplate.visualDefects?.length ? activeTemplate.visualDefects : VISUAL_DEFECT_ITEMS.map(i => ({ ...i }));
                          updateActiveTemplate(prev => ({
                            ...prev,
                            visualDefects: [...current, { code: `3.${current.length + 1}`, label: '' }],
                          }));
                        }}
                      >
                        <Plus className="mr-1 h-3 w-3" />Madde Ekle
                      </Button>
                    </div>
                    <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                      {(activeTemplate.visualDefects?.length ? activeTemplate.visualDefects : VISUAL_DEFECT_ITEMS).map((item, idx, arr) => (
                        <div key={idx} className="grid grid-cols-[64px_1fr_28px] items-center gap-1.5">
                          <Input
                            className="h-8 font-mono text-xs"
                            disabled={activeTemplate.visualInspectEnabled === false}
                            value={item.code}
                            onChange={e => {
                              const next = arr.map((row, i) => (i === idx ? { ...row, code: e.target.value } : { ...row }));
                              updateActiveTemplate(prev => ({ ...prev, visualDefects: next }));
                            }}
                          />
                          <Input
                            className="h-8 text-xs"
                            disabled={activeTemplate.visualInspectEnabled === false}
                            value={item.label}
                            placeholder="Hata açıklaması..."
                            onChange={e => {
                              const next = arr.map((row, i) => (i === idx ? { ...row, label: e.target.value } : { ...row }));
                              updateActiveTemplate(prev => ({ ...prev, visualDefects: next }));
                            }}
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-7 text-muted-foreground hover:text-destructive"
                            disabled={arr.length <= 1 || activeTemplate.visualInspectEnabled === false}
                            onClick={() => {
                              const next = arr.filter((_, i) => i !== idx).map(row => ({ ...row }));
                              updateActiveTemplate(prev => ({ ...prev, visualDefects: next }));
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-primary"
                          checked={activeTemplate.leakTest.enabled !== false}
                          onChange={e => updateActiveTemplate(prev => ({
                            ...prev,
                            leakTest: { ...prev.leakTest, enabled: e.target.checked },
                          }))}
                        />
                        Sızdırmazlık Testi:
                      </label>
                      <Input
                        className="h-8 flex-1 text-xs font-semibold"
                        disabled={activeTemplate.leakTest.enabled === false}
                        value={activeTemplate.labels?.leakTestTitle ?? '4. LEAK TEST'}
                        onChange={e => updateActiveTemplate(prev => ({ ...prev, labels: { ...prev.labels, leakTestTitle: e.target.value } }))}
                        placeholder="4. LEAK TEST"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="space-y-1">
                        <Label className="block h-7 pt-1.5 text-[11px] text-muted-foreground">Numune (Satır)</Label>
                        <Input type="number" className="h-8 text-xs" value={activeTemplate.sampleQuantity} onChange={e => updateNumberField('sampleQuantity', e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Input className="h-7 px-2 text-[11px] text-muted-foreground" disabled={activeTemplate.leakTest.enabled === false} value={activeTemplate.labels?.leakSampleQty ?? 'Sample Qty'} onChange={e => updateActiveTemplate(prev => ({ ...prev, labels: { ...prev.labels, leakSampleQty: e.target.value } }))} placeholder="Sample Qty" />
                        <Input type="number" disabled={activeTemplate.leakTest.enabled === false} className="h-8 text-xs" value={activeTemplate.leakTest.sampleQty} onChange={e => updateNumberField('leak.sampleQty', e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Input className="h-7 px-2 text-[11px] text-muted-foreground" disabled={activeTemplate.leakTest.enabled === false} value={activeTemplate.labels?.leakOk ?? 'Ok'} onChange={e => updateActiveTemplate(prev => ({ ...prev, labels: { ...prev.labels, leakOk: e.target.value } }))} placeholder="Ok" />
                        <Input type="number" disabled={activeTemplate.leakTest.enabled === false} className="h-8 text-xs" value={activeTemplate.leakTest.ok} onChange={e => updateNumberField('leak.ok', e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Input className="h-7 px-2 text-[11px] text-muted-foreground" disabled={activeTemplate.leakTest.enabled === false} value={activeTemplate.labels?.leakNok ?? 'Nok'} onChange={e => updateActiveTemplate(prev => ({ ...prev, labels: { ...prev.labels, leakNok: e.target.value } }))} placeholder="Nok" />
                        <Input type="number" disabled={activeTemplate.leakTest.enabled === false} className="h-8 text-xs" value={activeTemplate.leakTest.nok} onChange={e => updateNumberField('leak.nok', e.target.value)} />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {editorSection === 'dimensions' && (
              <div className="space-y-2.5 rounded-xl border p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={activeTemplate.gauges?.enabled === true}
                        onChange={e => updateActiveTemplate(prev => ({
                          ...prev,
                          gauges: {
                            enabled: e.target.checked,
                            title: prev.gauges?.title || 'GAUGES',
                            items: prev.gauges?.items?.length ? prev.gauges.items : DEFAULT_GAUGE_ITEMS.map(i => ({ ...i })),
                          },
                        }))}
                      />
                      2.
                    </label>
                    <Input
                      className="h-7 w-40 text-xs font-semibold"
                      disabled={activeTemplate.gauges?.enabled !== true}
                      value={activeTemplate.gauges?.title ?? 'GAUGES'}
                      onChange={e => updateActiveTemplate(prev => ({
                        ...prev,
                        gauges: {
                          enabled: prev.gauges?.enabled === true,
                          title: e.target.value,
                          items: prev.gauges?.items?.length ? prev.gauges.items : DEFAULT_GAUGE_ITEMS.map(i => ({ ...i })),
                        },
                      }))}
                      placeholder="GAUGES"
                    />
                    <span className="text-[11px] text-muted-foreground">
                      (Aktif edildiğinde 1. Dimensions altına eklenir ve EPVAT 3. bölüm olur)
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    disabled={activeTemplate.gauges?.enabled !== true}
                    onClick={() => updateActiveTemplate(prev => {
                      const current = prev.gauges?.items?.length ? prev.gauges.items : DEFAULT_GAUGE_ITEMS.map(i => ({ ...i }));
                      return {
                        ...prev,
                        gauges: {
                          enabled: true,
                          title: prev.gauges?.title || 'GAUGES',
                          items: [...current, { id: `g-${Date.now()}`, label: 'Yeni Mastar', result: '√' }],
                        },
                      };
                    })}
                  >
                    <Plus className="mr-1 h-3 w-3" />Mastar Ekle
                  </Button>
                </div>
                {activeTemplate.gauges?.enabled === true && (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {(activeTemplate.gauges.items?.length ? activeTemplate.gauges.items : DEFAULT_GAUGE_ITEMS).map((g, idx, arr) => (
                      <div key={g.id} className="flex items-center gap-1">
                        <Input
                          className="h-8 flex-1 text-xs"
                          value={g.label}
                          placeholder="Mastar başlığı..."
                          onChange={e => {
                            const next = arr.map((row, i) => (i === idx ? { ...row, label: e.target.value } : { ...row }));
                            updateActiveTemplate(prev => ({
                              ...prev,
                              gauges: {
                                enabled: true,
                                title: prev.gauges?.title || 'GAUGES',
                                items: next,
                              },
                            }));
                          }}
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                          disabled={arr.length <= 1}
                          onClick={() => {
                            const next = arr.filter((_, i) => i !== idx).map(row => ({ ...row }));
                            updateActiveTemplate(prev => ({
                              ...prev,
                              gauges: {
                                enabled: true,
                                title: prev.gauges?.title || 'GAUGES',
                                items: next,
                              },
                            }));
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              )}

              {editorSection === 'epvat' && (
              <div className="space-y-2.5 rounded-xl border p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={activeTemplate.hardness?.enabled === true}
                        onChange={e => updateActiveTemplate(prev => ({
                          ...prev,
                          hardness: {
                            enabled: e.target.checked,
                            title: prev.hardness?.title || 'HARDNESS',
                            subtitle: prev.hardness?.subtitle ?? 'A-B-C-D Points hardness : 160-200 Hv3',
                            valueHeader: prev.hardness?.valueHeader || 'Sertlik (HV)',
                            ...(prev.hardness?.imageDataUrl ? { imageDataUrl: prev.hardness.imageDataUrl } : {}),
                            sampleCount: prev.hardness?.sampleCount || 5,
                            groups: prev.hardness?.groups?.length ? prev.hardness.groups : DEFAULT_HARDNESS_GROUPS.map(g => ({ ...g })),
                          },
                        }))}
                      />
                      HARDNESS (4 Grup Yan Yana)
                    </label>
                    <Input
                      className="h-7 w-36 text-xs font-semibold"
                      disabled={activeTemplate.hardness?.enabled !== true}
                      value={activeTemplate.hardness?.title ?? 'HARDNESS'}
                      onChange={e => updateActiveTemplate(prev => ({
                        ...prev,
                        hardness: {
                          ...(prev.hardness || { enabled: true, sampleCount: 5, groups: DEFAULT_HARDNESS_GROUPS.map(g => ({ ...g })) }),
                          title: e.target.value,
                        },
                      }))}
                      placeholder="HARDNESS"
                    />
                  </div>
                  {activeTemplate.hardness?.enabled === true && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="inline-flex h-7 cursor-pointer items-center rounded-md border px-2 text-xs font-medium hover:bg-muted">
                        <Upload className="mr-1 h-3 w-3" />
                        {activeTemplate.hardness.imageDataUrl ? 'Görseli Değiştir' : 'Teknik Görsel Ekle'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          className="hidden"
                          onChange={async e => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              const dataUrl = await resizeImageToSignatureDataUrl(file, 1400, 700);
                              updateActiveTemplate(prev => ({
                                ...prev,
                                hardness: {
                                  ...(prev.hardness || { enabled: true, sampleCount: 5, groups: DEFAULT_HARDNESS_GROUPS.map(g => ({ ...g })) }),
                                  imageDataUrl: dataUrl,
                                },
                              }));
                            } catch { /* geçersiz dosya */ }
                          }}
                        />
                      </label>
                      {activeTemplate.hardness.imageDataUrl && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-destructive"
                          onClick={() => updateActiveTemplate(prev => ({
                            ...prev,
                            hardness: {
                              ...(prev.hardness || { enabled: true, sampleCount: 5, groups: DEFAULT_HARDNESS_GROUPS.map(g => ({ ...g })) }),
                              imageDataUrl: undefined,
                            },
                          }))}
                        >
                          Görseli Kaldır
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {activeTemplate.hardness?.enabled === true && (
                  <div className="space-y-2.5">
                    <div className="grid gap-2 sm:grid-cols-[1fr_150px_90px]">
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Alt Açıklama</Label>
                        <Input
                          className="h-8 text-xs"
                          value={activeTemplate.hardness.subtitle ?? ''}
                          onChange={e => updateActiveTemplate(prev => ({
                            ...prev,
                            hardness: {
                              ...(prev.hardness || { enabled: true, sampleCount: 5, groups: DEFAULT_HARDNESS_GROUPS.map(g => ({ ...g })) }),
                              subtitle: e.target.value,
                            },
                          }))}
                          placeholder="A-B-C-D Points hardness : 160-200 Hv3"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Değer Sütun Başlığı</Label>
                        <Input
                          className="h-8 text-xs"
                          value={activeTemplate.hardness.valueHeader ?? 'Sertlik (HV)'}
                          onChange={e => updateActiveTemplate(prev => ({
                            ...prev,
                            hardness: {
                              ...(prev.hardness || { enabled: true, sampleCount: 5, groups: DEFAULT_HARDNESS_GROUPS.map(g => ({ ...g })) }),
                              valueHeader: e.target.value,
                            },
                          }))}
                          placeholder="Sertlik (HV)"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Satır (1-10)</Label>
                        <Input
                          type="number"
                          min="1"
                          max="10"
                          className="h-8 text-xs"
                          value={activeTemplate.hardness.sampleCount || 5}
                          onChange={e => {
                            const n = Math.max(1, Math.min(10, Math.floor(Number(e.target.value) || 5)));
                            updateActiveTemplate(prev => ({
                              ...prev,
                              hardness: {
                                ...(prev.hardness || { enabled: true, sampleCount: 5, groups: DEFAULT_HARDNESS_GROUPS.map(g => ({ ...g })) }),
                                sampleCount: n,
                              },
                            }));
                          }}
                        />
                      </div>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {(activeTemplate.hardness.groups?.length ? activeTemplate.hardness.groups : DEFAULT_HARDNESS_GROUPS).map((grp, idx, arr) => {
                        const updateGrp = (patch: Partial<typeof grp>) => {
                          const next = arr.map((row, i) => (i === idx ? { ...row, ...patch } : { ...row }));
                          updateActiveTemplate(prev => ({
                            ...prev,
                            hardness: {
                              ...(prev.hardness || { enabled: true, sampleCount: 5, groups: DEFAULT_HARDNESS_GROUPS.map(g => ({ ...g })) }),
                              groups: next,
                            },
                          }));
                        };
                        return (
                          <div key={grp.id} className="space-y-1.5 rounded-lg border bg-muted/15 p-2">
                            <div className="grid grid-cols-[44px_1fr] gap-1.5">
                              <Input className="h-7 px-1.5 text-center font-mono text-xs font-bold" value={grp.prefix} onChange={e => updateGrp({ prefix: e.target.value })} placeholder="A" />
                              <Input className="h-7 px-2 text-xs" value={grp.spec} onChange={e => updateGrp({ spec: e.target.value })} placeholder="160-200" />
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <Input type="number" step="0.1" className="h-7 px-1.5 text-xs" value={grp.min} onChange={e => { const n = Number(e.target.value.replace(',', '.')); if (Number.isFinite(n)) updateGrp({ min: n }); }} placeholder="Min" />
                              <Input type="number" step="0.1" className="h-7 px-1.5 text-xs" value={grp.max} onChange={e => { const n = Number(e.target.value.replace(',', '.')); if (Number.isFinite(n)) updateGrp({ max: n }); }} placeholder="Max" />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              )}

              {editorSection === 'general' && (
              <div className="grid gap-3 md:grid-cols-2">
                {(() => {
                  const resolved = resolveTemplateSigners(activeTemplate, signers);
                  const controlledValue = activeTemplate.controlledBySignerId && signers.some(s => s.id === activeTemplate.controlledBySignerId)
                    ? activeTemplate.controlledBySignerId
                    : '__none__';
                  const approvedValue = activeTemplate.approvedBySignerId && signers.some(s => s.id === activeTemplate.approvedBySignerId)
                    ? activeTemplate.approvedBySignerId
                    : '__none__';
                  return (
                    <div className="space-y-3 rounded-xl border p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold">Kontrol ve Onay (Controlled / Approval By)</h4>
                        <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setTab('signers')}>
                          <Users className="mr-1 h-3.5 w-3.5" />Havuzu Yönet
                        </Button>
                      </div>
                      <div className="space-y-2.5">
                        <div className="space-y-1.5 rounded-lg border bg-muted/15 p-2.5">
                          <Label className="text-xs font-semibold">Controlled By</Label>
                          <Select value={controlledValue} onValueChange={v => handleSelectTemplateSigner('controlled', v)}>
                            <SelectTrigger className="h-8 bg-background text-xs">
                              <SelectValue placeholder="Havuzdan personel seçin..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">— Seçilmedi (Boş) —</SelectItem>
                              {signers.map(person => (
                                <SelectItem key={person.id} value={person.id}>
                                  {person.name || 'İsimsiz Personel'}{person.title ? ` — ${person.title}` : ''}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {(resolved.controlledByName || resolved.controlledByTitle || resolved.controlledBySignature) && (
                            <div className="flex items-center justify-between gap-2 rounded border bg-background px-2.5 py-1.5">
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold">{resolved.controlledByName || '—'}</div>
                                <div className="truncate text-[11px] text-muted-foreground">{resolved.controlledByTitle || 'Ünvan yok'}</div>
                              </div>
                              {resolved.controlledBySignature ? (
                                <img src={resolved.controlledBySignature} alt="Controlled By İmzası" className="h-8 max-w-[110px] shrink-0 object-contain" />
                              ) : (
                                <span className="shrink-0 text-[10px] text-muted-foreground">İmza yok</span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="space-y-1.5 rounded-lg border bg-muted/15 p-2.5">
                          <Label className="text-xs font-semibold">Approval By</Label>
                          <Select value={approvedValue} onValueChange={v => handleSelectTemplateSigner('approved', v)}>
                            <SelectTrigger className="h-8 bg-background text-xs">
                              <SelectValue placeholder="Havuzdan personel seçin..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">— Seçilmedi (Boş) —</SelectItem>
                              {signers.map(person => (
                                <SelectItem key={person.id} value={person.id}>
                                  {person.name || 'İsimsiz Personel'}{person.title ? ` — ${person.title}` : ''}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {(resolved.approvedByName || resolved.approvedByTitle || resolved.approvedBySignature) && (
                            <div className="flex items-center justify-between gap-2 rounded border bg-background px-2.5 py-1.5">
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold">{resolved.approvedByName || '—'}</div>
                                <div className="truncate text-[11px] text-muted-foreground">{resolved.approvedByTitle || 'Ünvan yok'}</div>
                              </div>
                              {resolved.approvedBySignature ? (
                                <img src={resolved.approvedBySignature} alt="Approval By İmzası" className="h-8 max-w-[110px] shrink-0 object-contain" />
                              ) : (
                                <span className="shrink-0 text-[10px] text-muted-foreground">İmza yok</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="space-y-2.5 rounded-xl border p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold">Doküman Bilgileri (Başlık / Değer)</h4>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-muted-foreground">Ön Ek:</span>
                      <Input className="h-7 w-36 font-mono text-xs" value={activeTemplate.certificatePrefix} onChange={e => updateActiveTemplate(prev => ({ ...prev, certificatePrefix: e.target.value }))} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-2">
                      <Input className="h-8 text-xs font-medium text-muted-foreground" value={activeTemplate.labels?.documentNumber ?? 'Document Number'} onChange={e => updateActiveTemplate(prev => ({ ...prev, labels: { ...prev.labels, documentNumber: e.target.value } }))} placeholder="Document Number" />
                      <Input className="h-8 font-mono text-xs" value={activeTemplate.documentNumber} onChange={e => updateActiveTemplate(prev => ({ ...prev, documentNumber: e.target.value }))} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input className="h-8 text-xs font-medium text-muted-foreground" value={activeTemplate.labels?.revisionNo ?? 'Doc.Revision No.'} onChange={e => updateActiveTemplate(prev => ({ ...prev, labels: { ...prev.labels, revisionNo: e.target.value } }))} placeholder="Doc.Revision No." />
                      <Input className="h-8 text-xs" value={activeTemplate.revisionNo} onChange={e => updateActiveTemplate(prev => ({ ...prev, revisionNo: e.target.value }))} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input className="h-8 text-xs font-medium text-muted-foreground" value={activeTemplate.labels?.revisionDate ?? 'Doc.Revision Date'} onChange={e => updateActiveTemplate(prev => ({ ...prev, labels: { ...prev.labels, revisionDate: e.target.value } }))} placeholder="Doc.Revision Date" />
                      <Input className="h-8 text-xs" value={activeTemplate.revisionDate} onChange={e => updateActiveTemplate(prev => ({ ...prev, revisionDate: e.target.value }))} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input className="h-8 text-xs font-medium text-muted-foreground" value={activeTemplate.labels?.publishedDate ?? 'Doc.Published Date'} onChange={e => updateActiveTemplate(prev => ({ ...prev, labels: { ...prev.labels, publishedDate: e.target.value } }))} placeholder="Doc.Published Date" />
                      <Input className="h-8 text-xs" value={activeTemplate.publishedDate} onChange={e => updateActiveTemplate(prev => ({ ...prev, publishedDate: e.target.value }))} />
                    </div>
                  </div>
                  <div className="space-y-1.5 border-t pt-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={activeTemplate.showCertificateDate === true}
                        onChange={e => updateActiveTemplate(prev => ({
                          ...prev,
                          showCertificateDate: e.target.checked,
                          certificateDate: e.target.checked && !prev.certificateDate ? new Date().toLocaleDateString('tr-TR') : prev.certificateDate,
                        }))}
                      />
                      5. Satırı Raporda Göster (Tarih)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        className="h-8 text-xs font-medium text-muted-foreground"
                        disabled={activeTemplate.showCertificateDate !== true}
                        value={activeTemplate.labels?.certificateDate ?? 'Certificate Date'}
                        onChange={e => updateActiveTemplate(prev => ({ ...prev, labels: { ...prev.labels, certificateDate: e.target.value } }))}
                        placeholder="Certificate Date"
                      />
                      <Input
                        className="h-8 text-xs"
                        disabled={activeTemplate.showCertificateDate !== true}
                        value={activeTemplate.certificateDate || ''}
                        onChange={e => updateActiveTemplate(prev => ({ ...prev, certificateDate: e.target.value }))}
                        placeholder={new Date().toLocaleDateString('tr-TR')}
                      />
                    </div>
                  </div>
                </div>
              </div>
              )}

              <div className="flex justify-end">
                <Button type="button" onClick={() => handleSaveTemplates()} disabled={saving}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  Şablonları Kaydet
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="signers" className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/20 p-3">
                <div className="space-y-0.5">
                  <h4 className="text-sm font-semibold">Ortak Kontrol &amp; Onay Personel Havuzu</h4>
                  <p className="text-xs text-muted-foreground">
                    Burada tanımlanan personeller, ünvanları ve imzaları tüm kalite sertifikası şablonlarında ortak olarak seçilebilir.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={handleAddSigner}>
                    <Plus className="mr-1.5 h-4 w-4" />Personel Ekle
                  </Button>
                  <Button type="button" size="sm" onClick={() => handleSaveTemplates('Kontrol & Onay Havuzu kaydedildi')} disabled={saving}>
                    {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
                    Havuzu Kaydet
                  </Button>
                </div>
              </div>

              {signers.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-12 text-center">
                  <Users className="h-9 w-9 text-muted-foreground/60" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium">Henüz personel eklenmedi</p>
                    <p className="text-xs text-muted-foreground">Kontrol ve Onay alanlarında seçmek için personel ve imzalarını ekleyin.</p>
                  </div>
                  <Button type="button" size="sm" onClick={handleAddSigner}>
                    <Plus className="mr-1.5 h-4 w-4" />İlk Personeli Ekle
                  </Button>
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {signers.map((person, index) => (
                    <div key={person.id} className="space-y-2.5 rounded-xl border p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="secondary" className="text-[11px]">Personel #{index + 1}</Badge>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() => handleRemoveSigner(person.id)}
                          title="Personeli Sil"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-xs">Ad Soyad</Label>
                          <Input
                            className="h-8 text-xs"
                            value={person.name}
                            onChange={e => handleUpdateSigner(person.id, { name: e.target.value })}
                            placeholder="Örn: Fikret İMURGE"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Ünvan</Label>
                          <Input
                            className="h-8 text-xs"
                            value={person.title}
                            onChange={e => handleUpdateSigner(person.id, { title: e.target.value })}
                            placeholder="Örn: Quality Control Officer"
                          />
                        </div>
                      </div>
                      <SignatureFieldBox
                        label={`${person.name.trim() || `Personel #${index + 1}`} İmzası`}
                        value={person.signature}
                        onDraw={() => setSignaturePadSignerId(person.id)}
                        onUpload={dataUrl => handleUpdateSigner(person.id, { signature: dataUrl })}
                        onClear={() => handleUpdateSigner(person.id, { signature: undefined })}
                      />
                    </div>
                  ))}
                </div>
              )}

              {signers.length > 0 && (
                <div className="flex justify-end">
                  <Button type="button" onClick={() => handleSaveTemplates('Kontrol & Onay Havuzu kaydedildi')} disabled={saving}>
                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    Havuzu Kaydet
                  </Button>
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <SignaturePadDialog
      open={signaturePadSignerId !== null}
      title={`${signers.find(s => s.id === signaturePadSignerId)?.name.trim() || 'Personel'} — İmza Çiz`}
      onOpenChange={open => !open && setSignaturePadSignerId(null)}
      onSave={dataUrl => {
        if (signaturePadSignerId) {
          handleUpdateSigner(signaturePadSignerId, { signature: dataUrl });
        }
        setSignaturePadSignerId(null);
      }}
    />

    <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>“{activeTemplate.name}” şablonu silinsin mi?</AlertDialogTitle>
          <AlertDialogDescription>
            Bu şablon ve içindeki tüm kalite değerleri kalıcı olarak silinecektir. Bu işlem geri alınamaz.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Vazgeç</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={event => {
              event.preventDefault();
              void handleDeleteTemplate();
            }}
          >
            Şablonu Sil
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}

function resizeImageToSignatureDataUrl(file: File, maxW = 360, maxH = 120): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Görsel dosyası okunamadı.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (file.type === 'image/svg+xml') {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Geçersiz görsel dosyası.'));
      img.onload = () => {
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas başlatılamadı.'));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

function SignatureFieldBox({
  label,
  value,
  onDraw,
  onUpload,
  onClear,
}: {
  label: string;
  value?: string;
  onDraw: () => void;
  onUpload: (dataUrl: string) => void;
  onClear: () => void;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const handleDownload = () => {
    if (!value) return;
    const safeName = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'imza';
    const link = document.createElement('a');
    link.href = value;
    link.download = `${safeName}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  return (
    <div className="space-y-1.5 rounded-lg border bg-muted/15 p-2">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
        {value && (
          <button type="button" onClick={onClear} className="text-[10px] font-medium text-destructive hover:underline">
            Kaldır
          </button>
        )}
      </div>
      <div className="flex h-12 items-center justify-center rounded border border-dashed bg-white px-2">
        {value ? (
          <img src={value} alt={label} className="max-h-10 max-w-full object-contain" />
        ) : (
          <span className="text-[10px] text-muted-foreground">İmza yok (isteğe bağlı)</span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1">
        <Button type="button" size="sm" variant="outline" className="h-7 px-1.5 text-[11px]" onClick={onDraw}>
          <PenTool className="mr-1 h-3 w-3" />Çiz
        </Button>
        <Button type="button" size="sm" variant="outline" className="h-7 px-1.5 text-[11px]" onClick={() => inputRef.current?.click()}>
          <Upload className="mr-1 h-3 w-3" />Yükle
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={async e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              const dataUrl = await resizeImageToSignatureDataUrl(file);
              onUpload(dataUrl);
            } catch { /* geçersiz dosya yoksayılır */ }
          }}
        />
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7 w-full px-1.5 text-[11px]"
        disabled={!value}
        onClick={handleDownload}
      >
        <Download className="mr-1 h-3 w-3" />İndir
      </Button>
    </div>
  );
}

function SignaturePadDialog({
  open,
  title,
  onOpenChange,
  onSave,
}: {
  open: boolean;
  title: string;
  onOpenChange: (open: boolean) => void;
  onSave: (dataUrl: string) => void;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const drawing = React.useRef(false);
  const [hasStroke, setHasStroke] = React.useState(false);

  const clearCanvas = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  }, []);

  React.useEffect(() => {
    if (open) setTimeout(clearCanvas, 0);
  }, [open, clearCanvas]);

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(event.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(event);
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawing.current = true;
    setHasStroke(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getPoint(event);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawing.current = false;
  };

  const handleConfirm = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    onSave(canvas.toDataURL('image/png'));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <PenTool className="h-4 w-4 text-primary" />{title}
          </DialogTitle>
          <DialogDescription>Aşağıdaki alana fare veya parmağınızla imzanızı çizin.</DialogDescription>
        </DialogHeader>
        <div className="overflow-hidden rounded-xl border-2 border-dashed bg-white">
          <canvas
            ref={canvasRef}
            width={420}
            height={160}
            className="block h-[160px] w-full cursor-crosshair touch-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button type="button" variant="outline" size="sm" onClick={clearCanvas}>Temizle</Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>İptal</Button>
            <Button type="button" disabled={!hasStroke} onClick={handleConfirm}>İmzayı Kullan</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditableRangeRow({
  label,
  placeholder,
  onLabel,
  min,
  max,
  step,
  onMin,
  onMax,
}: {
  label: string;
  placeholder: string;
  onLabel: (value: string) => void;
  min: number;
  max: number;
  step: string;
  onMin: (value: string) => void;
  onMax: (value: string) => void;
}) {
  return (
    <div className="grid grid-cols-[1fr_84px_84px] items-center gap-2">
      <Input className="h-8 text-xs font-medium" value={label} placeholder={placeholder} onChange={e => onLabel(e.target.value)} />
      <Input type="number" step={step} className="h-8 text-xs" value={min} onChange={e => onMin(e.target.value)} aria-label={`${label} alt sınır`} />
      <Input type="number" step={step} className="h-8 text-xs" value={max} onChange={e => onMax(e.target.value)} aria-label={`${label} üst sınır`} />
    </div>
  );
}

function RangeRow({
  label,
  min,
  max,
  step,
  onMin,
  onMax,
}: {
  label: string;
  min: number;
  max: number;
  step: string;
  onMin: (value: string) => void;
  onMax: (value: string) => void;
}) {
  return (
    <div className="grid grid-cols-[1fr_84px_84px] items-center gap-2">
      <span className="text-xs font-medium">{label}</span>
      <Input type="number" step={step} className="h-8 text-xs" value={min} onChange={e => onMin(e.target.value)} aria-label={`${label} alt sınır`} />
      <Input type="number" step={step} className="h-8 text-xs" value={max} onChange={e => onMax(e.target.value)} aria-label={`${label} üst sınır`} />
    </div>
  );
}
