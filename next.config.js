

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    // !! WARN !!
    // Dangerously allow production builds to successfully complete even if
    // your project has type errors.
    // !! WARN !!
    ignoreBuildErrors: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.crunchbase.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'i.hizliresim.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'encrypted-tbn0.gstatic.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: 'https',
        hostname: 'www.pngmart.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'iili.io',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'freeimage.host',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'clark.com.tr',
        port: '',
        pathname: '/**',
      },
    ],
  },
  webpack: (
    config,
    { isServer }
  ) => {
    // These packages are required by Genkit, but are only used on the server.
    // We don't want to bundle them on the client.
     config.externals.push(
      'genkit', 
      'zod',
      '@genkit-ai/core',
      '@genkit-ai/googleai',
      '@genkit-ai/firebase',
      '@genkit-ai/next',
      '@google-cloud/vertexai',
      'firebase-admin',
      // pdf-parse/pdfjs ESM paketi Next.js 14 sunucu paketleyicisinde çalışma
      // zamanında hata veriyor. Node.js'in CJS girişinden yüklenmesi için dışarıda tut.
      'pdf-parse',
      'pdfjs-dist'
    );

    if (!isServer) {
      // These modules are server-side only and should not be included in the client-side bundle.
      config.resolve.fallback = {
        ...config.resolve.fallback,
        "firebase-admin": false,
        "child_process": false,
        "fs": false,
        "net": false,
        "tls": false,
      };
    } else {
        // Required for react-email to work on the server.
        config.externals.push('esbuild');
    }

    return config
  },
};

module.exports = nextConfig;
