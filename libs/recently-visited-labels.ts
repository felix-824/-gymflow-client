import en from '../public/locales/en/recently-visited.json';
import kr from '../public/locales/kr/recently-visited.json';
import ru from '../public/locales/ru/recently-visited.json';

// Shared headers also render without this page's translation props, like Admin workspace labels.
export function recentlyVisitedLabels(locale?: string) {
	return locale === 'kr' ? kr : locale === 'ru' ? ru : en;
}
