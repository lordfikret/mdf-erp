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
} from '@react-email/components';
import * as React from 'react';

interface ReportData {
  summary: {
    totalProduction: number;
    totalScrap: number;
    efficiency: number;
  };
  byDepartment: {
    departmentName: string;
    totalProduction: number;
    totalScrap: number;
    efficiency: number;
    machines: {
      machineName: string;
      production: number;
      scrap: number;
    }[];
  }[];
}

interface KapsulReportEmailProps {
  reportDate: string;
  data: ReportData;
}

export const KapsulReportEmail = ({ reportDate, data }: KapsulReportEmailProps) => {

    const { summary, byDepartment } = data;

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
            
            {/* Summary Section */}
            <Section style={card}>
                <Heading as="h2" style={cardHeader}>Genel Özet</Heading>
                <Row>
                    <Column style={summaryColumn}>
                        <Text style={summaryLabel}>Toplam Üretim</Text>
                        <Text style={summaryValue}>{summary.totalProduction.toLocaleString('tr-TR')}</Text>
                    </Column>
                    <Column style={summaryColumn}>
                         <Text style={summaryLabel}>Toplam Hurda</Text>
                        <Text style={summaryValue} style-red>{summary.totalScrap.toLocaleString('tr-TR')}</Text>
                    </Column>
                    <Column style={summaryColumn}>
                         <Text style={summaryLabel}>Genel Verimlilik</Text>
                        <Text style={summaryValue} style-green>{`%${summary.efficiency.toFixed(2).replace('.', ',')}`}</Text>
                    </Column>
                </Row>
            </Section>

            {/* Department Details Section */}
            <Section style={{ padding: '0 48px'}}>
                <Heading as="h2" style={cardHeader}>Departman Bazında Üretim Detayları</Heading>
                {byDepartment.map((dept, index) => (
                    <div key={index} style={departmentCard}>
                        <h3 style={departmentTitle}>{dept.departmentName}</h3>
                         <table style={{...table, marginBottom: '10px'}} cellPadding="0" cellSpacing="0" width="100%">
                            <tr style={tableFooterRow}>
                                <td style={tableCell}>Toplam Üretim: <strong>{dept.totalProduction.toLocaleString('tr-TR')}</strong></td>
                                <td style={{...tableCell, color: '#dc2626'}}>Toplam Hurda: <strong>{dept.totalScrap.toLocaleString('tr-TR')}</strong></td>
                                <td style={{...tableCell, color: '#16a34a'}}>Verimlilik: <strong>%{dept.efficiency.toFixed(2).replace('.', ',')}</strong></td>
                            </tr>
                        </table>
                        <table style={table} cellPadding="0" cellSpacing="0" width="100%">
                            <thead style={tableHead}>
                                <tr>
                                    <th style={tableHeadCell}>Makine</th>
                                    <th style={{...tableHeadCell, textAlign: 'right'}}>Üretim</th>
                                    <th style={{...tableHeadCell, textAlign: 'right'}}>Hurda</th>
                                </tr>
                            </thead>
                            <tbody style={tableBody}>
                                {dept.machines.map(machine => (
                                    <tr key={machine.machineName} style={tableRow}>
                                        <td style={tableCell}>{machine.machineName}</td>
                                        <td style={{...tableCell, textAlign: 'right'}}>{machine.production.toLocaleString('tr-TR')}</td>
                                        <td style={{...tableCell, textAlign: 'right', color: '#dc2626'}}>{machine.scrap.toLocaleString('tr-TR')}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ))}
            </Section>

            <Link href="https://retim-takip.web.app/dashboard/uretim-raporu" style={button}>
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
  maxWidth: '800px',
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
    width: '33.33%',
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

const departmentCard = {
    border: '1px solid #e0e0e0',
    borderRadius: '8px',
    padding: '16px',
    marginBottom: '16px',
}

const departmentTitle = {
    fontSize: '16px',
    fontWeight: 'bold',
    margin: '0 0 10px',
}

const table = {
    width: '100%',
    borderCollapse: 'collapse' as const,
    marginTop: '10px',
};

const tableHead = {
    backgroundColor: '#f2f2f2',
};

const tableHeadCell = {
    padding: '8px',
    border: '1px solid #ddd',
    textAlign: 'left' as const,
    fontSize: '12px',
    fontWeight: 'bold',
};

const tableBody = {};

const tableRow = {
    borderBottom: '1px solid #ddd',
};

const tableCell = {
    padding: '8px',
    border: '1px solid #ddd',
    textAlign: 'left' as const,
    fontSize: '12px',
};

const tableFooterRow = {
    backgroundColor: '#f9fafb',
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
