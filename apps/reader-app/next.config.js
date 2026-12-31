/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Allows importing shared code from ../../packages
  experimental: { externalDir: true },
}

module.exports = nextConfig
