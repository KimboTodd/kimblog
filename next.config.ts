import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Parallel agents build into their own folder; default is unchanged.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Stop `next dev` from writing agent instructions into AGENTS.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    agentFeedback: false,
  },
  async redirects() {
    return [
      {
        source: '/dropchain-react',
        destination: '/dropchain',
        permanent: true,
      },
      {
        source: '/dropchain-react/',
        destination: '/dropchain',
        permanent: true,
      },
    ]
  },
}

export default nextConfig
