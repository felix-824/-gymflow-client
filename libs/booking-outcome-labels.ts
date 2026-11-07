import en from '../public/locales/en/booking-outcome.json';
import kr from '../public/locales/kr/booking-outcome.json';
import ru from '../public/locales/ru/booking-outcome.json';

export function bookingOutcomeLabels(locale?: string) {
	return locale === 'kr' ? kr : locale === 'ru' ? ru : en;
}
