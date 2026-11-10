import type { AppProps } from 'next/app';
import Head from 'next/head';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { CssBaseline } from '@mui/material';
import React, { useEffect, useState } from 'react';
import { handleAuthStorage, updateUserInfo } from '../libs/auth';
import LogoutTransition from '../libs/components/auth/LogoutTransition';
import { light } from '../scss/MaterialTheme';
import { ApolloProvider } from '@apollo/client';
import { useApollo } from '../apollo/client';
import { appWithTranslation, useTranslation } from 'next-i18next';
import { documentLanguage } from '../libs/document-language';
import enGyms from '../public/locales/en/gyms.json';
import krGyms from '../public/locales/kr/gyms.json';
import ruGyms from '../public/locales/ru/gyms.json';
import enAbout from '../public/locales/en/about.json';
import krAbout from '../public/locales/kr/about.json';
import ruAbout from '../public/locales/ru/about.json';
import '../scss/app.scss';
import '../scss/pc/main.scss';
import '../scss/mobile/main.scss';

const App = ({ Component, pageProps, router }: AppProps) => {
	const description = router.locale === 'kr' ? krAbout.Intro : router.locale === 'ru' ? ruAbout.Intro : enAbout.Intro;
	// Shared navigation needs the feature namespace on every route, including SSR.
	const { i18n } = useTranslation('common');
	if (typeof i18n.hasResourceBundle === 'function' && typeof i18n.addResourceBundle === 'function') {
		for (const [locale, messages] of Object.entries({ en: enGyms, kr: krGyms, ru: ruGyms })) {
			if (!i18n.hasResourceBundle(locale, 'gyms')) i18n.addResourceBundle(locale, 'gyms', messages);
		}
	}
	// @ts-ignore
	const [theme, setTheme] = useState(createTheme(light));
	const client = useApollo(pageProps.initialApolloState);
	useEffect(() => {
		const syncLanguage = () => { document.documentElement.lang = documentLanguage(router.locale); };
		syncLanguage();
		router.events.on('routeChangeComplete', syncLanguage);
		return () => { router.events.off('routeChangeComplete', syncLanguage); };
	}, [router]);
	useEffect(() => {
		const restore = () => { void updateUserInfo(); };
		restore();
		window.addEventListener('storage', handleAuthStorage);
		window.addEventListener('focus', restore);
		return () => {
			window.removeEventListener('storage', handleAuthStorage);
			window.removeEventListener('focus', restore);
		};
	}, []);

	return (
		<ApolloProvider client={client}>
			<Head>
				<meta name="description" content={description} key="description" />
			</Head>
			<ThemeProvider theme={theme}>
				<CssBaseline />
				<LogoutTransition>
					<Component {...pageProps} />
				</LogoutTransition>
			</ThemeProvider>
		</ApolloProvider>
	);
};

export default appWithTranslation(App);
