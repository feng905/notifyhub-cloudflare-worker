/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  transpilePackages: ['@notifyhub/shared'],
};

module.exports = nextConfig;
