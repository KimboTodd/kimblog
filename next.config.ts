import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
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
