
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

interface DailyReportEmailProps {
  data: {
    reportDate: string;
    totalProduction: number;
    totalScrap: number;
    efficiency: number;
    topPerformers: { name: string; production: number }[];
  };
}

export const DailyReportEmail = ({ data }: DailyReportEmailProps) => (
  <Html>
    <Head />
    <Preview>Günlük Üretim Raporu Özeti: {data.reportDate}</Preview>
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
        <Heading style={h1}>Günlük Üretim Raporu - {data.reportDate}</Heading>
        <Text style={text}>
          Aşağıda bugünün üretim verilerinin bir özetini bulabilirsiniz.
        </Text>
        <Section style={card}>
          <Heading as="h2" style={cardHeader}>Genel Bakış</Heading>
          <Text style={cardText}><strong>Toplam Üretim:</strong> {data.totalProduction.toLocaleString('tr-TR')} adet</Text>
          <Text style={cardText}><strong>Toplam Hurda:</strong> {data.totalScrap.toLocaleString('tr-TR')} adet</Text>
          <Text style={cardText}><strong>Genel Verimlilik:</strong> %{data.efficiency.toFixed(2).replace('.', ',')}</Text>
        </Section>
        <Section style={card}>
            <Heading as="h2" style={cardHeader}>En Yüksek Performans</Heading>
            {data.topPerformers.map((performer, index) => (
                <Text key={index} style={cardText}><strong>{performer.name}:</strong> {performer.production.toLocaleString('tr-TR')} adet</Text>
            ))}
        </Section>
        <Text style={text}>
          Detaylı raporlar için lütfen ERP sistemine giriş yapın.
        </Text>
        <Link href="https://retim-takip.web.app/dashboard" style={button}>
          Detayları Gör
        </Link>
        <Text style={footer}>
          Medefence Üretim Takip Sistemi
        </Text>
      </Container>
    </Body>
  </Html>
);

export default DailyReportEmail;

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

const cardText = {
    fontSize: '14px',
    lineHeight: '20px',
    margin: '0 0 5px',
    color: '#333',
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
