import Swal from 'sweetalert2';
import 'animate.css';
import { Messages } from './config';
import { i18n } from 'next-i18next';
import enDialogs from '../public/locales/en/dialogs.json';
import krDialogs from '../public/locales/kr/dialogs.json';
import ruDialogs from '../public/locales/ru/dialogs.json';
import enMember from '../public/locales/en/member.json';
import krMember from '../public/locales/kr/member.json';
import ruMember from '../public/locales/ru/member.json';

export const sweetErrorHandling = async (err: any) => {
	await Swal.fire({
		icon: 'error',
		text: err.message,
		showConfirmButton: false,
	});
};

export const sweetTopSuccessAlert = async (msg: string, duration: number = 2000) => {
	await Swal.fire({
		position: 'center',
		icon: 'success',
		title: msg.replace('Definer: ', ''),
		showConfirmButton: false,
		timer: duration,
	});
};

export const sweetContactAlert = async (msg: string, duration: number = 10000) => {
	await Swal.fire({
		title: msg,
		showClass: {
			popup: 'animate__bounceIn',
		},
		showConfirmButton: false,
		timer: duration,
	}).then();
};

export const confirmationDialogLabels = (locale?: string) =>
	locale === 'kr' ? krDialogs : locale === 'ru' ? ruDialogs : enDialogs;

export const sweetConfirmAlert = (
	msg: string,
	controls: { Confirm: string; Cancel: string } = confirmationDialogLabels(i18n?.language),
) => {
	return new Promise(async (resolve, reject) => {
		await Swal.fire({
			icon: 'question',
			text: msg,
			showClass: {
				popup: 'animate__bounceIn',
			},
			showCancelButton: true,
			showConfirmButton: true,
			confirmButtonText: controls.Confirm,
			cancelButtonText: controls.Cancel,
			confirmButtonColor: '#e92C28',
			cancelButtonColor: '#bdbdbd',
		}).then((response) => {
			if (response?.isConfirmed) resolve(true);
			else resolve(false);
		});
	});
};

export const sweetLoginConfirmAlert = (msg: string) => {
	return new Promise(async (resolve, reject) => {
		await Swal.fire({
			text: msg,
			showCancelButton: true,
			showConfirmButton: true,
			color: '#212121',
			confirmButtonColor: '#e92C28',
			cancelButtonColor: '#bdbdbd',
			confirmButtonText: 'Login',
		}).then((response) => {
			if (response?.isConfirmed) resolve(true);
			else resolve(false);
		});
	});
};

export const sweetErrorAlert = async (msg: string, duration: number = 3000) => {
	const locale = i18n?.language;
	const dialogs = confirmationDialogLabels(locale);
	const member = locale === 'kr' ? krMember : locale === 'ru' ? ruMember : enMember;
	const messages = new Map<string, string>([
		['please login first!', member['Sign in required']],
		['Please login first!', member['Sign in required']],
		['Comments must contain 1–100 characters.', dialogs['Comment length']],
		['Select a comment to update!', dialogs['Select comment']],
		['Provide data to update your comment!', dialogs['Comment data']],
	]);
	for (const resource of [enMember, krMember, ruMember]) {
		messages.set(resource['Sign in required'], member['Sign in required']);
	}
	for (const resource of [enDialogs, krDialogs, ruDialogs]) {
		for (const key of ['Comment length', 'Select comment', 'Comment data'] as const) {
			messages.set(resource[key], dialogs[key]);
		}
	}
	await Swal.fire({
		icon: 'error',
		title: messages.get(msg) ?? dialogs['Request error'],
		showConfirmButton: false,
		timer: duration,
	});
};

export const sweetMixinErrorAlert = async (msg: string, duration: number = 3000) => {
	const locale = i18n?.language;
	const dialogs = confirmationDialogLabels(locale);
	const member = locale === 'kr' ? krMember : locale === 'ru' ? ruMember : enMember;
	const messages = new Map<string, string>([
		['please login first!', member['Sign in required']],
		['Please login first!', member['Sign in required']],
		['Comments must contain 1–100 characters.', dialogs['Comment length']],
		['Select a comment to update!', dialogs['Select comment']],
		['Provide data to update your comment!', dialogs['Comment data']],
	]);
	for (const resource of [enMember, krMember, ruMember]) {
		messages.set(resource['Sign in required'], member['Sign in required']);
	}
	for (const resource of [enDialogs, krDialogs, ruDialogs]) {
		for (const key of ['Comment length', 'Select comment', 'Comment data'] as const) {
			messages.set(resource[key], dialogs[key]);
		}
	}
	await Swal.fire({
		icon: 'error',
		title: messages.get(msg) ?? dialogs['Request error'],
		showConfirmButton: false,
		timer: duration,
	});
};

export const sweetMixinSuccessAlert = async (msg: string, duration: number = 2000) => {
	const dialogs = confirmationDialogLabels(i18n?.language);
	const messages = new Map<string, string>([
		['Successfully commented!', dialogs['Comment posted']],
		['Successfully updated!', dialogs['Comment updated']],
		['Successfully deleted!', dialogs['Comment deleted']],
	]);
	await Swal.fire({
		icon: 'success',
		title: messages.get(msg) ?? msg,
		showConfirmButton: false,
		timer: duration,
	});
};

export const sweetBasicAlert = async (text: string) => {
	Swal.fire(text);
};

export const sweetErrorHandlingForAdmin = async (err: any) => {
	const errorMessage = err.message ?? Messages.error1;
	await Swal.fire({
		icon: 'error',
		text: errorMessage,
		showConfirmButton: false,
	});
};

export const sweetTopSmallSuccessAlert = async (
	msg: string,
	duration: number = 2000,
	enable_forward: boolean = false,
) => {
	const dialogs = confirmationDialogLabels(i18n?.language);
	const Toast = Swal.mixin({
		toast: true,
		position: 'top-end',
		showConfirmButton: false,
		timer: duration,
		timerProgressBar: true,
	});

	Toast.fire({
		icon: 'success',
		title: msg === 'success' || msg === 'Success!' ? dialogs['Action success'] : msg,
	}).then((data) => {
		if (enable_forward) {
			window.location.reload();
		}
	});
};
