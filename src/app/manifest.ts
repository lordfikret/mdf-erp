import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return { id: '/medef-erp', name: 'MEDEF ERP', short_name: 'MEDEF ERP', start_url: '/tasks', scope: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#2563eb', icons: [{ src: '/api/notifications/icon?size=192', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: '/api/notifications/icon?size=512', sizes: '512x512', type: 'image/png', purpose: 'any' }] };
}
