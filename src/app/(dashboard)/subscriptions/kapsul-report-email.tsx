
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
  Row
} from '@react-email/components';
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface KapsulReportEmailProps {
  reportDate: string;
  data: {
    reportData: any[];
    totals: any;
    packageTotals: any;
  };
}

export const KapsulReportEmail = ({ reportDate, data }: KapsulReportEmailProps) => {

    const { reportData, totals, packageTotals } = data;

    // This is a simplified representation. 
    // For a complex table like in the UI, you'd need a more robust way to get all machine headers.
    // For now, let's assume a fixed set for simplicity or derive them dynamically if possible.
    const machinesHat1 = Object.keys(totals.hat1 || {});
    const machinesHat2 = Object.keys(totals.hat2 || {});

    return (
        <Html>
        <Head />
        <Preview>Üretim Raporu Özeti: {reportDate}</Preview>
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
                <Heading style={h1}>Üretim Raporu - {reportDate}</Heading>

                <Section style={card}>
                    <Heading as="h2" style={cardHeader}>Dönem Özeti</Heading>
                    <table width="100%" cellPadding="0" cellSpacing="0">
                        <tr>
                            <td style={{ ...tableCell, padding: '10px' }}>
                                <h3 style={subHeader}>Toplam Paketlenen Adetler</h3>
                                <Row>
                                    {Object.entries(packageTotals).map(([kalibre, total]) => (
                                        (total as number) > 0 && (
                                            <Column key={kalibre} style={{ padding: '0 10px' }}>
                                                <Text style={summaryLabel}>{kalibre}</Text>
                                                <Text style={summaryValue}>{(total as number).toLocaleString('tr-TR')}</Text>
                                            </Column>
                                        )
                                    ))}
                                </Row>
                            </td>
                        </tr>
                    </table>
                </Section>
                
                <Section style={card}>
                    <Heading as="h2" style={cardHeader}>Üretim Verileri</Heading>
                     <table style={table} cellPadding="0" cellSpacing="0" width="100%">
                        <thead style={tableHead}>
                            <tr>
                                <th style={{...tableHeadCell, width: '15%'}}>Tarih</th>
                                <th style={tableHeadCell}>Vardiya</th>
                                <th style={tableHeadCell}>Kalibre</th>
                                {/* Dynamically create headers for machines */}
                                {machinesHat1.map(m => <th key={`h1-${m}`} style={{...tableHeadCell, textAlign: 'right'}}>{m}</th>)}
                                {machinesHat2.map(m => <th key={`h2-${m}`} style={{...tableHeadCell, textAlign: 'right'}}>{m}</th>)}
                            </tr>
                        </thead>
                        <tbody style={tableBody}>
                            {reportData.map((row, index) => (
                                <tr key={index} style={tableRow}>
                                    <td style={tableCell}>{row.date}</td>
                                    <td style={{...tableCell, textAlign: 'center'}}>{row.vardiya}</td>
                                    <td style={{...tableCell, textAlign: 'center'}}>{row.kalibre}</td>
                                    {/* Data for machines */}
                                    {machinesHat1.map(m => {
                                      const machineData = row.hat1[m];
                                      const uretim = machineData?.uretim || 0;
                                      return <td key={`d1-${m}`} style={{...tableCell, textAlign: 'right', fontFamily: 'monospace'}}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</td>
                                    })}
                                    {machinesHat2.map(m => {
                                      const machineData = row.hat2[m];
                                      const uretim = machineData?.uretim || 0;
                                      return <td key={`d2-${m}`} style={{...tableCell, textAlign: 'right', fontFamily: 'monospace'}}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</td>
                                    })}
                                </tr>
                            ))}
                            <tr style={tableFooterRow}>
                                <td colSpan={3} style={{...tableCell, fontWeight: 'bold'}}>TOPLAM</td>
                                {machinesHat1.map(m => {
                                    const uretim = totals.hat1[m]?.uretim || 0;
                                    return <td key={`t1-${m}`} style={{...tableCell, textAlign: 'right', fontWeight: 'bold', fontFamily: 'monospace'}}>{uretim.toLocaleString('tr-TR')}</td>
                                })}
                                 {machinesHat2.map(m => {
                                    const uretim = totals.hat2[m]?.uretim || 0;
                                    return <td key={`t2-${m}`} style={{...tableCell, textAlign: 'right', fontWeight: 'bold', fontFamily: 'monospace'}}>{uretim.toLocaleString('tr-TR')}</td>
                                })}
                            </tr>
                        </tbody>
                    </table>
                </Section>

                <Link href="https://retim-takip.web.app/kapsul-fabrikasi/kapsul-raporu" style={button}>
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
  margin: '0 auto',
  padding: '20px 0 48px',
  width: '100%',
  maxWidth: '1200px',
};

const logoContainer = {
    padding: '0 24px',
};

const h1 = {
  color: '#1d1d1d',
  fontSize: '28px',
  fontWeight: 'bold',
  padding: '0 24px',
};

const card = {
    border: '1px solid #e0e0e0',
    borderRadius: '8px',
    padding: '16px',
    marginBottom: '16px',
    backgroundColor: '#ffffff',
}

const cardHeader = {
    fontSize: '18px',
    fontWeight: 'bold',
    margin: '0 0 10px',
    color: '#1d1d1d',
};

const subHeader = {
  fontSize: '16px',
  fontWeight: 'bold',
  margin: '0 0 10px',
};

const summaryLabel = {
  fontSize: '14px',
  color: '#555',
  margin: '0 0 4px',
};

const summaryValue = {
  fontSize: '20px',
  fontWeight: 'bold',
  margin: '0',
};

const table = {
    width: '100%',
    borderCollapse: 'collapse' as const,
};

const tableHead = {
    backgroundColor: '#f9fafb',
};

const tableHeadCell = {
    padding: '8px 12px',
    border: '1px solid #e0e0e0',
    textAlign: 'left' as const,
    fontSize: '12px',
    fontWeight: '600',
    color: '#374151',
};

const tableBody = {};

const tableRow = {
    borderBottom: '1px solid #e0e0e0',
};

const tableCell = {
    padding: '8px 12px',
    border: '1px solid #e0e0e0',
    textAlign: 'left' as const,
    fontSize: '12px',
    color: '#374151',
};

const tableFooterRow = {
    backgroundColor: '#f3f4f6',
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
