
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

export interface KapsulReport3EmailProps {
  reportDate: string;
  data: {
    reportData: any[];
    packageTotals: any;
    visibleColumns: {id: string, label: string}[];
    title: string;
  };
}

export const KapsulReport3Email = ({ reportDate, data }: KapsulReport3EmailProps) => {

    const { reportData, packageTotals, visibleColumns, title } = data;

    const baseColumns = visibleColumns.filter(c => ['tarih', 'vardiya', 'kalibre'].includes(c.id));
    const metricColumns = visibleColumns.filter(c => !baseColumns.map(bc => bc.id).includes(c.id));

    return (
        <Html>
        <Head />
        <Preview>{title}</Preview>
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
                <Heading style={h1}>{title}</Heading>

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
                                {visibleColumns.map(col => <th key={col.id} style={{...tableHeadCell, textAlign: 'center'}}>{col.label}</th>)}
                            </tr>
                        </thead>
                        <tbody style={tableBody}>
                            {reportData.map((row, index) => (
                                <tr key={index} style={tableRow}>
                                   {visibleColumns.map(col => {
                                        const cellValue = row[col.id];
                                        const displayValue = typeof cellValue === 'number' ? cellValue.toLocaleString('tr-TR') : cellValue;
                                        return <td key={col.id} style={{...tableCell, textAlign: 'center', fontFamily: 'monospace'}}>{displayValue || '-'}</td>
                                   })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Section>

                <Link href="https://retim-takip.web.app/kapsul-fabrikasi/kapsul-raporu-3" style={button}>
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

export default KapsulReport3Email;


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
    fontSize: '10px',
    fontWeight: '600',
    color: '#374151',
    whiteSpace: 'nowrap' as const,
};

const tableBody = {};

const tableRow = {
    borderBottom: '1px solid #e0e0e0',
};

const tableCell = {
    padding: '8px 12px',
    border: '1px solid #e0e0e0',
    textAlign: 'left' as const,
    fontSize: '10px',
    color: '#374151',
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
