
import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
  Column,
  Row,
  Hr,
} from '@react-email/components';
import * as React from 'react';

interface KapsulReportEmailProps {
  reportDate: string;
  reportData: any[]; // The main table data
  reportTotals: any; // The summary totals
  packageTotals: { SP: number; SR: number; LR: number };
}

export const KapsulReportEmail = ({ reportDate, reportData, reportTotals, packageTotals }: KapsulReportEmailProps) => {

    const totalPackages = packageTotals.SP + packageTotals.SR + packageTotals.LR;

    return (
        <Html>
        <Head />
        <Preview>Kapsül Raporu Özeti: {reportDate}</Preview>
        <Body style={main}>
            <Container style={container}>
            <Section style={logoContainer}>
                <Img
                    src="https://images.crunchbase.com/image/upload/c_pad,h_256,w_256,f_auto,q_auto:eco,dpr_1/54a422821e1b446994fa413bb11a79ac"
                    width="80"
                    height="80"
                    alt="Medefence Logo"
                />
            </Section>
            <Heading style={h1}>Kapsül Üretim Raporu - {reportDate}</Heading>
            <Text style={text}>
                Aşağıda seçilen döneme ait üretim verilerinin bir özetini bulabilirsiniz.
            </Text>
            
            {/* Summary Section */}
            {totalPackages > 0 && (
                 <Section style={card}>
                    <Heading as="h2" style={cardHeader}>Dönem Özeti: Toplam Paketlenen Adetler</Heading>
                    <Row>
                        {packageTotals.SP > 0 && <Column style={summaryColumn}><Text style={summaryLabel}>SP 9mm</Text><Text style={summaryValue}>{packageTotals.SP.toLocaleString('tr-TR')}</Text></Column>}
                        {packageTotals.SR > 0 && <Column style={summaryColumn}><Text style={summaryLabel}>SR 5.56mm</Text><Text style={summaryValue}>{packageTotals.SR.toLocaleString('tr-TR')}</Text></Column>}
                        {packageTotals.LR > 0 && <Column style={summaryColumn}><Text style={summaryLabel}>LR 7.62mm</Text><Text style={summaryValue}>{packageTotals.LR.toLocaleString('tr-TR')}</Text></Column>}
                    </Row>
                </Section>
            )}

            {/* Table Section */}
            <Section>
                <Heading as="h2" style={{...cardHeader, padding: '0 48px'}}>Üretim Detayları</Heading>
                <table style={table} cellPadding="0" cellSpacing="0">
                    <thead style={tableHead}>
                        <tr>
                            <th style={tableHeadCell}>Tarih</th>
                            <th style={tableHeadCell}>Vardiya</th>
                            <th style={tableHeadCell}>Kalibre</th>
                            <th style={tableHeadCell}>Makine</th>
                            <th style={tableHeadCell}>Üretim</th>
                            <th style={tableHeadCell}>Hurda</th>
                            <th style={tableHeadCell}>OK</th>
                            <th style={tableHeadCell}>Hata %</th>
                        </tr>
                    </thead>
                    <tbody style={tableBody}>
                        {reportData.map((row, index) => (
                           <React.Fragment key={`row-${index}`}>
                            {Object.entries(row.hat1).concat(Object.entries(row.hat2)).map(([machineName, data]: [string, any], machineIndex) => {
                                 const uretim = data.uretim || 0;
                                 if (uretim === 0) return null; // Don't show rows with 0 production
                                 const hurda = data.hurda || 0;
                                 const ok = uretim - hurda;
                                 const hataOrani = uretim > 0 ? (hurda / uretim) * 100 : 0;
                                return (
                                <tr key={`${index}-${machineIndex}`} style={tableRow}>
                                    {machineIndex === 0 && <td rowSpan={Object.entries(row.hat1).concat(Object.entries(row.hat2)).filter(([_,d]:[string, any]) => d.uretim > 0).length} style={{...tableCell, verticalAlign: 'top'}}>{row.date}</td>}
                                    {machineIndex === 0 && <td rowSpan={Object.entries(row.hat1).concat(Object.entries(row.hat2)).filter(([_,d]:[string, any]) => d.uretim > 0).length} style={{...tableCell, verticalAlign: 'top'}}>{row.vardiya}</td>}
                                    {machineIndex === 0 && <td rowSpan={Object.entries(row.hat1).concat(Object.entries(row.hat2)).filter(([_,d]:[string, any]) => d.uretim > 0).length} style={{...tableCell, verticalAlign: 'top'}}>{row.kalibre}</td>}
                                    <td style={tableCell}>{machineName}</td>
                                    <td style={tableCell}>{uretim.toLocaleString('tr-TR')}</td>
                                    <td style={tableCell}>{hurda.toLocaleString('tr-TR')}</td>
                                    <td style={{...tableCell, fontWeight: 'bold'}}>{ok.toLocaleString('tr-TR')}</td>
                                    <td style={{...tableCell, fontWeight: 'bold'}}>%{hataOrani.toFixed(2).replace('.', ',')}</td>
                                </tr>
                                )
                            })}
                           </React.Fragment>
                        ))}
                    </tbody>
                     <tfoot>
                        {Object.keys(reportTotals.hat1).concat(Object.keys(reportTotals.hat2)).map((machineName, index) => {
                             const data = reportTotals.hat1[machineName] || reportTotals.hat2[machineName] || {uretim: 0, hurda: 0};
                             if (data.uretim === 0) return null;
                             const ok = data.uretim - data.hurda;
                             const hataOrani = data.uretim > 0 ? (data.hurda / data.uretim) * 100 : 0;
                            return (
                             <tr key={`total-${index}`} style={tableFooterRow}>
                                {index === 0 && <td colSpan={3} style={{...tableCell, textAlign: 'center', fontWeight: 'bold'}}>AY TOPLAMI</td>}
                                <td style={tableCell}>{machineName}</td>
                                <td style={tableCell}>{data.uretim.toLocaleString('tr-TR')}</td>
                                <td style={tableCell}>{data.hurda.toLocaleString('tr-TR')}</td>
                                <td style={{...tableCell, fontWeight: 'bold'}}>{ok.toLocaleString('tr-TR')}</td>
                                <td style={{...tableCell, fontWeight: 'bold'}}>%{hataOrani.toFixed(2).replace('.', ',')}</td>
                            </tr>
                            )
                        })}
                    </tfoot>
                </table>
            </Section>

            <Link href="https://retim-takip.web.app/dashboard/kapsul-fabrikasi/kapsul-raporu" style={button}>
                Detaylı Raporu Gör
            </Link>
            <Text style={footer}>
                Medefence Üretim Takip Sistemi
            </Text>
            </Container>
        </Body>
        </Html>
    )
};

export default KapsulReportEmail;


// Styles
const main = {
  backgroundColor: '#f6f9fc',
  fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const container = {
  backgroundColor: '#ffffff',
  margin: '0 auto',
  padding: '20px 0 48px',
  marginBottom: '64px',
  border: '1px solid #f0f0f0',
  borderRadius: '4px',
};

const logoContainer = {
    padding: '0 48px',
};

const h1 = {
  color: '#1d1d1d',
  fontSize: '28px',
  fontWeight: 'bold',
  padding: '0 48px',
};

const text = {
  color: '#333',
  fontSize: '14px',
  lineHeight: '24px',
  padding: '0 48px',
};

const card = {
    border: '1px solid #e0e0e0',
    borderRadius: '8px',
    padding: '16px',
    margin: '0 48px 16px',
    backgroundColor: '#f9fafb',
}

const cardHeader = {
    fontSize: '18px',
    fontWeight: 'bold',
    margin: '0 0 10px',
    color: '#1d1d1d',
};

const summaryColumn = {
    padding: '0 10px',
    textAlign: 'center' as const,
};

const summaryLabel = {
    color: '#555',
    fontSize: '12px',
    margin: 0,
};

const summaryValue = {
    color: '#1d1d1d',
    fontSize: '20px',
    fontWeight: 'bold',
    margin: '4px 0 0',
};


const table = {
    width: '100%',
    borderCollapse: 'collapse' as const,
    marginTop: '20px',
    padding: '0 48px',
};

const tableHead = {
    backgroundColor: '#f2f2f2',
};

const tableHeadCell = {
    padding: '8px 12px',
    border: '1px solid #ddd',
    textAlign: 'left' as const,
    fontSize: '12px',
    fontWeight: 'bold',
    color: '#333',
};

const tableBody = {};

const tableRow = {
    borderBottom: '1px solid #ddd',
};

const tableCell = {
    padding: '8px 12px',
    border: '1px solid #ddd',
    textAlign: 'left' as const,
    fontSize: '12px',
    color: '#333',
};

const tableFooterRow = {
    backgroundColor: '#f9f9f9',
    fontWeight: 'bold',
};

const button = {
  backgroundColor: '#007bff',
  borderRadius: '5px',
  color: '#fff',
  fontSize: '16px',
  fontWeight: 'bold',
  textDecoration: 'none',
  textAlign: 'center' as const,
  display: 'block',
  width: '200px',
  padding: '12px 0',
  margin: '32px auto',
};

const footer = {
  color: '#8898aa',
  fontSize: '12px',
  lineHeight: '16px',
  textAlign: 'center' as const,
};
