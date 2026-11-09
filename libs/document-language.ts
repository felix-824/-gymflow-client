export function documentLanguage(locale?: string): 'en' | 'ko' | 'ru' {
	return locale === 'kr' ? 'ko' : locale === 'ru' ? 'ru' : 'en';
}
