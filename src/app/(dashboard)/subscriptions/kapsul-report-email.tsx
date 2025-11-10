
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
} from '@react-email/components';
import * as React from 'react';

export interface KapsulReportEmailProps {
  reportDate: string;
  data: {
    departments: {
      departmentName: string;
      machines: {
        machineName: string;
        metrics: Record<string, number>;
      }[];
    }[];
    allMetricNames: string[];
    totals: any;
    packageTotals: any;
  };
}

export const KapsulReportEmail = ({ reportDate, data }: KapsulReportEmailProps) => {

    const { departments, allMetricNames, totals, packageTotals } = data;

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
            
            <Section style={{ padding: '0 24px'}}>
                {(departments || []).map((dept, index) => (
                    <div key={index} style={departmentCard}>
                        <h3 style={departmentTitle}>{dept.departmentName}</h3>
                        <table style={table} cellPadding="0" cellSpacing="0" width="100%">
                            <thead style={tableHead}>
                                <tr>
                                    <th style={{...tableHeadCell, width: '25%'}}>Makine</th>
                                    {(allMetricNames || []).map(metricName => (
                                        <th key={metricName} style={{...tableHeadCell, textAlign: 'right'}}>{metricName}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody style={tableBody}>
                                {(dept.machines || []).map(machine => (
                                    <tr key={machine.machineName} style={tableRow}>
                                        <td style={tableCell}>{machine.machineName}</td>
                                         {(allMetricNames || []).map(metricName => (
                                            <td key={metricName} style={{...tableCell, textAlign: 'right', fontFamily: 'monospace'}}>
                                                {(machine.metrics[metricName] || 0) > 0 ? (machine.metrics[metricName] || 0).toLocaleString('tr-TR') : '-'}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                                 <tr style={tableFooterRow}>
                                    <td style={tableCell}><strong>Toplam</strong></td>
                                    {(allMetricNames || []).map(metricName => (
                                        <td key={`total-${metricName}`} style={{...tableCell, textAlign: 'right', fontWeight: 'bold', fontFamily: 'monospace'}}>
                                            {dept.machines.reduce((sum, m) => sum + (m.metrics[metricName] || 0), 0).toLocaleString('tr-TR')}
                                        </td>
                                    ))}
                                </tr>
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
  maxWidth: '900px',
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

const departmentCard = {
    border: '1px solid #e0e0e0',
    borderRadius: '8px',
    padding: '16px',
    marginBottom: '16px',
    backgroundColor: '#ffffff',
}

const departmentTitle = {
    fontSize: '18px',
    fontWeight: 'bold',
    margin: '0 0 12px',
    color: '#1d1d1d',
}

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
