import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Stop `next dev` from writing agent instructions into AGENTS.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    agentFeedback: false,
  },
}

export default nextConfig
