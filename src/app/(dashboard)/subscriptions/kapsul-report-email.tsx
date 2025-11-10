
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
import { cn } from '@/lib/utils';
import { type Department, type Machine } from '@/lib/data';

interface KapsulReportEmailProps {
  reportDate: string;
  reportData: any[]; // The main table data
  reportTotals: any; // The summary totals
  packageTotals: { SP: number; SR: number; LR: number };
  departments: Department[];
  machinesByDepartment: _.Dictionary<Machine[]>;
}

export const KapsulReportEmail = ({ reportDate, reportData, reportTotals, packageTotals, departments, machinesByDepartment }: KapsulReportEmailProps) => {

    const totalPackages = packageTotals.SP + packageTotals.SR + packageTotals.LR;
    const kapsulDepartments = departments;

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
            <Section style={{ padding: '0 48px'}}>
                <Heading as="h2" style={cardHeader}>Üretim Detayları</Heading>
                <table style={table} cellPadding="0" cellSpacing="0" width="100%">
                    <thead style={tableHead}>
                        <tr>
                            <th style={{...tableHeadCell, ...stickyColumn(0)}} rowSpan={3}>Tarih</th>
                            <th style={{...tableHeadCell, ...stickyColumn(1)}} rowSpan={3}>Vardiya</th>
                            <th style={{...tableHeadCell, ...stickyColumn(2)}} rowSpan={3}>Kalibre</th>
                            {kapsulDepartments.map(dept => {
                                const deptMachines = (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol'));
                                if (deptMachines.length === 0) return null;
                                const colSpan = deptMachines.reduce((acc, m) => {
                                    const isSimple = m.name.includes('Ecza Sürme') || m.name.includes('Kağıt Kesme') || m.name.includes('Paketleme');
                                    return acc + (isSimple ? 2 : 4);
                                }, 0);
                                if (colSpan === 0) return null;
                                const deptName = dept.name.replace("Kapsül Montaj", "").trim();
                                return <th key={dept.id} colSpan={colSpan} style={{...tableHeadCell, textAlign: 'center'}}>{deptName}</th>
                            })}
                        </tr>
                        <tr>
                            {kapsulDepartments.flatMap(dept => {
                                const deptMachines = (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol'));
                                return deptMachines.map(m => {
                                    const isSimpleMachine = m.name.includes('Ecza Sürme') || m.name.includes('Kağıt Kesme') || m.name.includes('Paketleme');
                                    const colSpan = isSimpleMachine ? 2 : 4;
                                    const borderStyle = m.name === 'Ecza Sürme (2.Hat)' ? { borderLeft: '2px solid #9ca3af' } : {};
                                    return <th key={`${dept.id}-${m.id}-mach-header`} colSpan={colSpan} style={{...tableHeadCell, ...borderStyle, textAlign: 'center', fontSize: '10px'}}>{m.name}</th>
                                });
                            })}
                        </tr>
                        <tr>
                            {kapsulDepartments.flatMap(dept =>
                                (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol')).flatMap(machine => {
                                    const isSimpleMachine = machine.name.includes('Ecza Sürme') || machine.name.includes('Kağıt Kesme') || machine.name.includes('Paketleme');
                                    const borderStyle = machine.name === 'Ecza Sürme (2.Hat)' ? { borderLeft: '2px solid #9ca3af' } : {};
                                    
                                    if (isSimpleMachine) {
                                        return [
                                          <th key={`${dept.id}-${machine.id}-uretim-subheader`} style={{...tableHeadCell, ...borderStyle, textAlign: 'center', fontSize: '9px'}}>Üretim</th>,
                                          <th key={`${dept.id}-${machine.id}-hurda-subheader`} style={{...tableHeadCell, textAlign: 'center', fontSize: '9px'}}>Hurda</th>
                                        ];
                                    }
                                    return [
                                        <th key={`${dept.id}-${machine.id}-uretim-subheader`} style={{...tableHeadCell, ...borderStyle, textAlign: 'center', fontSize: '9px'}}>Üretim</th>,
                                        <th key={`${dept.id}-${machine.id}-hurda-subheader`} style={{...tableHeadCell, textAlign: 'center', fontSize: '9px'}}>Hurda</th>,
                                        <th key={`${dept.id}-${machine.id}-ok-subheader`} style={{...tableHeadCell, textAlign: 'center', fontSize: '9px', backgroundColor: '#ecfdf5'}}>OK</th>,
                                        <th key={`${dept.id}-${machine.id}-hata-subheader`} style={{...tableHeadCell, textAlign: 'center', fontSize: '9px', backgroundColor: '#fee2e2'}}>HATA %</th>
                                    ];
                                })
                            )}
                        </tr>
                    </thead>
                    <tbody style={tableBody}>
                        {reportData.map((row, index) => {
                             const getRowColor = (kalibre: string) => {
                                switch (kalibre) {
                                  case "SP": return '#f0fdf4';
                                  case "SR": return '#fef2f2';
                                  case "LR": return '#eef2ff';
                                  default: return '#ffffff';
                                }
                              };
                            return (
                            <tr key={index} style={{...tableRow, backgroundColor: getRowColor(row.kalibre)}}>
                                <td style={{...tableCell, ...stickyColumn(0)}}>{row.date}</td>
                                <td style={{...tableCell, ...stickyColumn(1), textAlign: 'center'}}>{row.vardiya}</td>
                                <td style={{...tableCell, ...stickyColumn(2), textAlign: 'center'}}>{row.kalibre}</td>
                                {kapsulDepartments.flatMap(dept =>
                                    (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol')).flatMap(machine => {
                                        const isSimpleMachine = machine.name.includes('Ecza Sürme') || machine.name.includes('Kağıt Kesme') || machine.name.includes('Paketleme');
                                        const machineData = machine.name.includes('1.Hat') ? row.hat1[machine.name] : row.hat2[machine.name];
                                        const uretim = machineData?.uretim || 0;
                                        const hurda = machineData?.hurda || 0;
                                        const borderStyle = machine.name === 'Ecza Sürme (2.Hat)' ? { borderLeft: '2px solid #9ca3af' } : {};
                                        
                                        if (isSimpleMachine) {
                                            return [
                                              <td key={`${dept.id}-${machine.id}-uretim-data-${index}`} style={{...tableCell, ...borderStyle, textAlign: 'center'}}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</td>,
                                              <td key={`${dept.id}-${machine.id}-hurda-data-${index}`} style={{...tableCell, textAlign: 'center'}}>{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</td>
                                            ];
                                        }
                                        const ok = uretim - hurda;
                                        const hataOrani = uretim > 0 ? (hurda / uretim) * 100 : 0;
                                        return [
                                            <td key={`${dept.id}-${machine.id}-uretim-data-${index}`} style={{...tableCell, ...borderStyle, textAlign: 'center'}}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</td>,
                                            <td key={`${dept.id}-${machine.id}-hurda-data-${index}`} style={{...tableCell, textAlign: 'center'}}>{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</td>,
                                            <td key={`${dept.id}-${machine.id}-ok-data-${index}`} style={{...tableCell, textAlign: 'center', fontWeight: 'bold'}}>{ok > 0 ? ok.toLocaleString('tr-TR') : '-'}</td>,
                                            <td key={`${dept.id}-${machine.id}-hata-data-${index}`} style={{...tableCell, textAlign: 'center', fontWeight: 'bold'}}>{hataOrani > 0 ? `%${hataOrani.toFixed(2).replace('.',',')}` : '-'}</td>
                                        ]
                                    })
                                )}
                            </tr>
                        )})}
                        {/* Totals Row */}
                        <tr style={tableFooterRow}>
                             <td colSpan={3} style={{...tableCell, textAlign: 'center', fontWeight: 'bold', ...stickyColumn(0)}}>AY TOPLAMI</td>
                             {kapsulDepartments.flatMap(dept =>
                                (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol')).flatMap(machine => {
                                    const isSimpleMachine = machine.name.includes('Ecza Sürme') || machine.name.includes('Kağıt Kesme') || machine.name.includes('Paketleme');
                                    const hatData = machine.name.includes('1.Hat') ? reportTotals.hat1 : reportTotals.hat2;
                                    const uretim = hatData[machine.name]?.uretim || 0;
                                    const hurda = hatData[machine.name]?.hurda || 0;
                                     const borderStyle = machine.name === 'Ecza Sürme (2.Hat)' ? { borderLeft: '2px solid #9ca3af' } : {};

                                    if (isSimpleMachine) {
                                        return [
                                          <td key={`${dept.id}-${machine.id}-uretim-total`} style={{...tableCell, ...borderStyle, textAlign: 'center'}}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</td>,
                                          <td key={`${dept.id}-${machine.id}-hurda-total`} style={{...tableCell, textAlign: 'center'}}>{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</td>
                                        ];
                                    }
                                    const ok = uretim - hurda;
                                    const hataOrani = uretim > 0 ? (hurda / uretim) * 100 : 0;
                                    return [
                                        <td key={`${dept.id}-${machine.id}-uretim-total`} style={{...tableCell, ...borderStyle, textAlign: 'center'}}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</td>,
                                        <td key={`${dept.id}-${machine.id}-hurda-total`} style={{...tableCell, textAlign: 'center'}}>{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</td>,
                                        <td key={`${dept.id}-${machine.id}-ok-total`} style={{...tableCell, textAlign: 'center', fontWeight: 'bold'}}>{ok > 0 ? ok.toLocaleString('tr-TR') : '-'}</td>,
                                        <td key={`${dept.id}-${machine.id}-hata-total`} style={{...tableCell, textAlign: 'center', fontWeight: 'bold'}}>{hataOrani > 0 ? `%${hataOrani.toFixed(2).replace('.',',')}` : '-'}</td>
                                    ]
                                })
                            )}
                        </tr>
                    </tbody>
                </table>
            </Section>

            <Link href="https://retim-takip.web.app/dashboard/kapsul-fabrikasi/kapsul-raporu-2" style={button}>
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
  backgroundColor: '#ffffff',
  fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const container = {
  margin: '0 auto',
  padding: '20px 0 48px',
  width: '100%',
  maxWidth: '1200px',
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


const table = {
    width: '100%',
    borderCollapse: 'collapse' as const,
    marginTop: '20px',
};

const tableHead = {
    backgroundColor: '#f2f2f2',
};

const tableHeadCell = {
    padding: '4px 8px',
    border: '1px solid #ddd',
    textAlign: 'left' as const,
    fontSize: '10px',
    fontWeight: 'bold',
    color: '#333',
    verticalAlign: 'middle',
};

const tableBody = {};

const tableRow = {
    borderBottom: '1px solid #ddd',
};

const tableCell = {
    padding: '4px 8px',
    border: '1px solid #ddd',
    textAlign: 'left' as const,
    fontSize: '10px',
    color: '#333',
    verticalAlign: 'middle',
};

const tableFooterRow = {
    backgroundColor: '#e5e7eb',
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

const stickyColumn = (index: number) => ({
  position: 'sticky' as 'sticky',
  left: index === 0 ? 0 : (index === 1 ? '70px' : '130px'), // Adjust based on previous columns' widths
  backgroundColor: '#f2f2f2', // Match header bg for sticky
  zIndex: 10,
});
