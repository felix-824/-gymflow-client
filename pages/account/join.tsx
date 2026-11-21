import React, { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { NextPage } from 'next';
import Image from 'next/image';
import { useRouter } from 'next/router';
import { Button, CircularProgress, IconButton } from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import { beginGoogleLogin, beginNaverLogin, completeGoogleLogin, completeNaverLogin, logIn, signUp } from '../../libs/auth';
import { googleAccountRequest, googleCompletionError, googleCompletionRedirect } from '../../libs/auth/google';
import { naverAccountRequest, naverCompletionError, naverCompletionRedirect } from '../../libs/auth/naver';
import { REACT_APP_API_URL } from '../../libs/config';
import { accountAuthErrorMessage, roleAuthDestination } from '../../libs/auth-form';
import { userVar } from '../../apollo/store';
import enAuthUi from '../../public/locales/en/auth-ui.json';
import krAuthUi from '../../public/locales/kr/auth-ui.json';
import ruAuthUi from '../../public/locales/ru/auth-ui.json';

export const getStaticProps = async ({ locale }: any) => ({
	props: { ...(await serverSideTranslations(locale, ['common', 'auth-errors', 'auth-ui'])) },
});

const Join: NextPage = () => {
	const router = useRouter();
	const { t } = useTranslation('common');
	const { t: authErrorT } = useTranslation('auth-errors');
	const { t: uiT } = useTranslation('auth-ui');
	const completionCopy = router.locale === 'kr' ? krAuthUi : router.locale === 'ru' ? ruAuthUi : enAuthUi;
	const [input, setInput] = useState({ nick: '', password: '', confirmPassword: '', phone: '' });
	const [loginView, setLoginView] = useState(true);
	const [googleOnboarding, setGoogleOnboarding] = useState(false);
	const [completionProvider, setCompletionProvider] = useState<'google' | 'naver'>('google');
	const [googleChecking, setGoogleChecking] = useState(false);
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState('');
	const [mismatch, setMismatch] = useState(false);
	const [visible, setVisible] = useState({ password: false, confirmPassword: false });
	const writeLock = useRef(false);
	const confirmInput = useRef<HTMLInputElement>(null);
	const mounted = useRef(false);
	const callbackInitialized = useRef(false);
	const callbackVersion = useRef(0);
	const callbackCleanup = useRef<Promise<void> | null>(null);
	const latestRouter = useRef(router);
	latestRouter.current = router;
	const oauth = router.query.oauth;
	const consumeGoogleCallbackQuery = useCallback((): Promise<void> => {
		if (callbackCleanup.current) return callbackCleanup.current;
		const current = latestRouter.current;
		if (current.query.oauth === undefined && current.query.provider === undefined) return Promise.resolve();
		const query = { ...current.query };
		delete query.oauth;
		delete query.provider;
		const task = current.replace({ pathname: current.pathname, query }, undefined, { shallow: true, scroll: false })
			.then((replaced) => { if (!replaced) throw new Error('Could not consume Google callback'); });
		callbackCleanup.current = task;
		const release = () => { if (callbackCleanup.current === task) callbackCleanup.current = null; };
		void task.then(release, release);
		return task;
	}, []);
	useEffect(() => {
		mounted.current = true;
		return () => { mounted.current = false; };
	}, []);
	useEffect(() => {
		if (!router.isReady) return;
		const initialCallback = !callbackInitialized.current;
		callbackInitialized.current = true;
		if (typeof oauth !== 'string' || !['success', 'onboarding', 'error'].includes(oauth)) return;
		// Only the initial document callback may enter completion; later stale markers are cleanup only.
		if (!initialCallback) {
			void consumeGoogleCallbackQuery().catch(() => { if (mounted.current) setError(completionCopy.GOOGLE_FAILED); });
			return;
		}
		const version = ++callbackVersion.current;
		const referrer = latestRouter.current.query.referrer;
		const provider = latestRouter.current.query.provider === 'naver' ? 'naver' : 'google';
		const failure = provider === 'naver' ? completionCopy.NAVER_FAILED : completionCopy.GOOGLE_FAILED;
		const current = () => mounted.current && callbackVersion.current === version;
		setGoogleChecking(true);
		void (async () => {
			try {
				// Keep the operation alive across this shallow replacement; query changes must not restart it.
				await consumeGoogleCallbackQuery();
				if (!current()) return;
				if (oauth === 'error') throw new Error('Google sign-in failed');
				if (oauth === 'onboarding') {
					await (provider === 'naver' ? naverAccountRequest : googleAccountRequest)('onboarding');
					if (current()) { setCompletionProvider(provider); setGoogleOnboarding(true); setError(''); }
				} else {
					await (provider === 'naver' ? completeNaverLogin : completeGoogleLogin)();
					if (current()) await latestRouter.current.replace(roleAuthDestination(referrer, userVar()));
				}
			} catch { if (current()) setError(failure); }
			finally { if (current()) setGoogleChecking(false); }
		})();
	}, [router.isReady, oauth, consumeGoogleCallbackQuery, completionCopy]);
	const authBusy = submitting || googleChecking;
	const startProvider = async (provider: 'google' | 'naver') => {
		if (writeLock.current || submitting) return;
		callbackInitialized.current = true;
		callbackVersion.current++;
		writeLock.current = true;
		setGoogleChecking(false);
		setGoogleOnboarding(false);
		setSubmitting(true);
		setError('');
		try {
			const url = new URL('/auth/' + provider, REACT_APP_API_URL);
			url.searchParams.set('locale', router.locale ?? 'en');
			url.searchParams.set('referrer', typeof router.query.referrer === 'string' ? router.query.referrer : '/');
			await consumeGoogleCallbackQuery();
			await (provider === 'naver' ? beginNaverLogin : beginGoogleLogin)(url.toString());
		} catch { setError(provider === 'naver' ? completionCopy.NAVER_FAILED : uiT('GOOGLE_FAILED')); }
		finally { writeLock.current = false; setSubmitting(false); }
	};

	/** HANDLERS **/
	const viewChangeHandler = async (nextLoginView: boolean) => {
		if (writeLock.current || googleChecking) return;
		callbackVersion.current++;
		if (latestRouter.current.query.oauth !== undefined) {
			writeLock.current = true;
			setGoogleChecking(true);
			try { await consumeGoogleCallbackQuery(); }
			catch { setError(completionCopy.GOOGLE_FAILED); return; }
			finally { writeLock.current = false; setGoogleChecking(false); }
		}
		setGoogleOnboarding(false);
		setLoginView(nextLoginView);
		setInput((previous) => ({ ...previous, password: '', confirmPassword: '' }));
		setVisible({ password: false, confirmPassword: false });
		setError('');
		setMismatch(false);
	};
	const handleInput = (name: keyof typeof input, value: string) => {
		setInput((previous) => ({ ...previous, [name]: value }));
		setError('');
		setMismatch(false);
	};
	const submitHandler = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (writeLock.current || googleChecking) return;
		setError('');
		if (googleOnboarding) {
			writeLock.current = true;
			setSubmitting(true);
			try {
				const request = completionProvider === 'naver' ? naverAccountRequest : googleAccountRequest;
				const redirect = completionProvider === 'naver' ? naverCompletionRedirect : googleCompletionRedirect;
				const result = await request('complete', { memberNick: input.nick, memberPhone: input.phone });
				window.location.replace(redirect(result.redirect, window.location.origin));
			} catch (err) { setError(completionProvider === 'naver' ? completionCopy[naverCompletionError(err)] : uiT(googleCompletionError(err))); }
			finally { writeLock.current = false; setSubmitting(false); }
			return;
		}
		if (!loginView && input.password !== input.confirmPassword) {
			setMismatch(true);
			setError(t('Auth.Password mismatch'));
			confirmInput.current?.focus();
			return;
		}
		writeLock.current = true;
		setSubmitting(true);
		try {
			if (loginView) await logIn(input.nick, input.password, { handleErrorLocally: true });
			else await signUp(input.nick, input.password, input.phone, { handleErrorLocally: true });
			await router.push(roleAuthDestination(router.query.referrer, userVar()));
		} catch (err: unknown) {
			setError(
				accountAuthErrorMessage(err, t('Auth.Connection error'), t('Auth.Auth error'), {
					credentials: authErrorT('Invalid credentials'),
					duplicate: authErrorT('Duplicate registration'),
				}),
			);
		} finally {
			writeLock.current = false;
			setSubmitting(false);
		}
	};
	const passwordField = (name: 'password' | 'confirmPassword', label: string) => (
		<div className="auth-field">
			<label htmlFor={`auth-${name}`}>
				<LockOutlinedIcon aria-hidden="true" />
				{t(`Auth.${label}`)}
			</label>
			<div className="auth-input-wrap">
				<LockOutlinedIcon className="auth-input-icon" aria-hidden="true" />
				<input
					ref={name === 'confirmPassword' ? confirmInput : undefined}
					id={`auth-${name}`}
					name={name}
					type={visible[name] ? 'text' : 'password'}
					value={input[name]}
					onChange={(event) => handleInput(name, event.target.value)}
					autoComplete={loginView ? 'current-password' : 'new-password'}
					required
					minLength={5}
					maxLength={12}
					placeholder={
						loginView
							? uiT('Password placeholder')
							: t(name === 'password' ? 'Auth.Create password' : 'Auth.Repeat password')
					}
					disabled={authBusy}
					aria-invalid={name === 'confirmPassword' && mismatch}
					aria-describedby={name === 'confirmPassword' && mismatch ? 'auth-error' : undefined}
				/>
				<IconButton
					type="button"
					className="auth-visibility"
					disabled={authBusy}
					aria-label={t(
						`Auth.${visible[name] ? 'Hide' : 'Show'} ${name === 'password' ? 'password' : 'confirm password'}`,
					)}
					aria-pressed={visible[name]}
					aria-controls={`auth-${name}`}
					onClick={() => setVisible((previous) => ({ ...previous, [name]: !previous[name] }))}
				>
					{visible[name] ? <VisibilityOffOutlinedIcon /> : <VisibilityOutlinedIcon />}
				</IconButton>
			</div>
		</div>
	);

	return (
		<div className="auth-page">
			<div className="auth-content">
				<div className="auth-composition">
					<section className="auth-form-panel" aria-labelledby="auth-title">
						<div className="auth-form-inner">
							<div className="auth-mode-switch" role="group" aria-label={t('Auth.Authentication mode')}>
								<Button
									type="button"
									aria-pressed={loginView}
									disabled={authBusy}
									onClick={() => viewChangeHandler(true)}
								>
									{t('Auth.Log In')}
								</Button>
								<Button
									type="button"
									aria-pressed={!loginView}
									disabled={authBusy}
									onClick={() => viewChangeHandler(false)}
								>
									{t('Auth.Sign Up')}
								</Button>
							</div>
							<div className="auth-form-heading">
								<h1 id="auth-title">{googleOnboarding ? completionCopy['Complete title'] : t(loginView ? 'Auth.Welcome back' : 'Auth.Create Account')}</h1>
								<p>{googleOnboarding ? completionCopy['Complete intro'] : uiT(loginView ? 'Login intro' : 'Signup intro')}</p>
							</div>
							<form onSubmit={submitHandler} aria-busy={authBusy} aria-describedby={error ? 'auth-error' : undefined}>
								<div className="auth-field">
									<label htmlFor="auth-nick">{t('Auth.Nickname')}</label>
									<div className="auth-input-wrap">
										<PersonOutlineRoundedIcon className="auth-input-icon" aria-hidden="true" />
										<input
											id="auth-nick"
											name="nick"
											autoComplete="username"
											type="text"
											required
											minLength={3}
											maxLength={12}
											autoCapitalize="none"
											spellCheck={false}
											placeholder={uiT('Nickname placeholder')}
											value={input.nick}
											onChange={(event) => handleInput('nick', event.target.value)}
											disabled={authBusy}
										/>
									</div>
								</div>
								{(!loginView || googleOnboarding) && (
									<div className="auth-field">
										<label htmlFor="auth-phone">
											<PhoneOutlinedIcon aria-hidden="true" />
											{uiT('Phone Number')}
										</label>
										<div className="auth-input-wrap">
											<PhoneOutlinedIcon className="auth-input-icon" aria-hidden="true" />
											<input
												id="auth-phone"
												name="phone"
												autoComplete="tel"
												type="tel"
												required
												minLength={googleOnboarding ? 6 : undefined}
												maxLength={googleOnboarding ? 32 : undefined}
												placeholder="+82 10-0000-0000"
												value={input.phone}
												onChange={(event) => handleInput('phone', event.target.value)}
												disabled={authBusy}
											/>
										</div>
									</div>
								)}
								{!googleOnboarding && passwordField('password', 'Password')}
								{!googleOnboarding && !loginView && passwordField('confirmPassword', 'Confirm Password')}
								{error && (
									<p id="auth-error" className="auth-error" role="alert">
										{error}
									</p>
								)}
								<Button
									type="submit"
									variant="contained"
									className="auth-submit"
									disabled={authBusy}
									endIcon={submitting ? <CircularProgress size={18} color="inherit" /> : <ArrowForwardRoundedIcon />}
								>
									{googleOnboarding && !submitting ? completionCopy['Complete action'] : t(submitting ? 'Auth.Submitting' : loginView ? 'Auth.Log In' : 'Auth.Create Account')}
								</Button>
							</form>
							<div className="auth-provider-divider">
								<span>{uiT('Continue')}</span>
							</div>
							<div
								className="auth-providers"
								role="group"
								aria-label={uiT('Providers')}
							>
								<Button type="button" className="auth-provider" disabled={submitting} onClick={() => void startProvider('google')}>
									<svg viewBox="0 0 24 24" aria-hidden="true">
										<path
											fill="#4285f4"
											d="M21.6 12.2c0-.7-.1-1.5-.2-2.2H12v4.2h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.4 3-7.5Z"
										/>
										<path
											fill="#34a853"
											d="M12 22c2.7 0 5-.9 6.6-2.3l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z"
										/>
										<path fill="#fbbc05" d="M6.4 14.1a6 6 0 0 1 0-4.2V7.3H3.1a10 10 0 0 0 0 9.4Z" />
										<path
											fill="#ea4335"
											d="M12 5.8c1.5 0 2.8.5 3.8 1.5l2.9-2.9A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.9 5.3l3.3 2.6A6 6 0 0 1 12 5.8Z"
										/>
									</svg>
									Google
								</Button>
								<Button type="button" className="auth-provider" disabled={submitting} onClick={() => void startProvider('naver')}>
									<svg viewBox="0 0 24 24" aria-hidden="true">
										<rect width="24" height="24" rx="3" fill="#03c75a" />
										<path fill="#fff" d="M6 6h4l4 6V6h4v12h-4l-4-6v6H6Z" />
									</svg>
									Naver
								</Button>
							</div>
							<p className="auth-switch-helper">
								{t(loginView ? 'Auth.New here' : 'Auth.Already registered')}{' '}
								<button type="button" disabled={authBusy} onClick={() => viewChangeHandler(!loginView)}>
									{t(loginView ? 'Auth.Sign Up' : 'Auth.Log In')}
								</button>
							</p>
						</div>
					</section>
					<aside className="auth-editorial" aria-labelledby="auth-editorial-title">
						<Image
							src="/img/discovery/gyms-interior.webp"
							alt=""
							fill
							sizes="(max-width: 900px) 100vw, 60vw"
							priority
						/>
						<div className="auth-editorial-copy">
							<p className="auth-editorial-brand">GYMFLOW</p>
							<h2 id="auth-editorial-title">
								<span>{uiT('Train')}</span>
								<span>{uiT('Book')}</span>
								<span>{uiT('Progress')}</span>
							</h2>
							<p className="auth-editorial-description">{uiT('Editorial copy')}</p>
						</div>
					</aside>
				</div>
			</div>
		</div>
	);
};

export default withLayoutBasic(Join);
