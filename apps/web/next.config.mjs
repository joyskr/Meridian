const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, '');
const proxyApi = apiBase && /^https?:\/\//i.test(apiBase);

const nextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_API_PROXY_PATH: proxyApi ? '/api' : '' },
  async rewrites() {
    return proxyApi ? [{ source: '/api/:path*', destination: `${apiBase}/:path*` }] : [];
  }
};

export default nextConfig;
