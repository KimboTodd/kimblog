import dynamic from 'next/dynamic'
import Head from 'next/head'
import styles from './styles.module.css'

const GameIsland = dynamic(
  () => import('../../components/dropchain/GameIsland'),
  {
    ssr: false,
    loading: () => <p className={styles.loading}>Loading DropChain…</p>,
  },
)

export default function DropChainPage() {
  return (
    <>
      <Head>
        <title>DropChain</title>
        <meta
          key="viewport"
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
      </Head>
      <div className={`${styles.container} ${styles.crt}`}>
        <GameIsland />
      </div>
    </>
  )
}
