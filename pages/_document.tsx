import { Html, Head, Main, NextScript, DocumentProps } from 'next/document';
import { documentLanguage } from '../libs/document-language';

export default function Document({ locale }: DocumentProps) {
	return (
		<Html lang={documentLanguage(locale)}>
			<Head>
				<meta name="robots" content="index,follow" />
				<link rel="icon" type="image/svg+xml" href="/img/logo/gymflow-mark.svg" />

				{/* SEO */}
				<meta name="keyword" content={'GymFlow, fitness programs, personal training, trainers, Korea'} />
			</Head>
			<body>
				<Main />
				<NextScript />
			</body>
		</Html>
	);
}
