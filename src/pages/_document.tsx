import { Head, Html, Main, NextScript } from 'next/document';

export default function Document() {
  return <Html lang="vi">
    <Head>
      <script src={`${process.env.NEXT_PUBLIC_BASE_PATH}/legacy-links.js`} />
      <link rel="icon" type="image/svg+xml" sizes="any" href={`${process.env.NEXT_PUBLIC_BASE_PATH}/english-900.svg`} />
      <link rel="apple-touch-icon" sizes="180x180" href={`${process.env.NEXT_PUBLIC_BASE_PATH}/apple-touch-icon.png`} />
      <meta name="theme-color" content="#f5f7fa" />
    </Head>
    <body><Main /><NextScript /></body>
  </Html>;
}
