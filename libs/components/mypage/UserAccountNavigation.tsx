import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import FavoriteBorderRoundedIcon from '@mui/icons-material/FavoriteBorderRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import PeopleOutlineRoundedIcon from '@mui/icons-material/PeopleOutlineRounded';

const destinations = [
	{ label: 'My Bookings', mobile: 'Bookings', category: 'myBookings', Icon: EventNoteOutlinedIcon },
	{ label: 'Favorites', mobile: 'Favorites', category: 'myFavorites', Icon: FavoriteBorderRoundedIcon },
	{ label: 'My Articles', mobile: 'My Articles', category: 'myArticles', Icon: ArticleOutlinedIcon },
	{ label: 'My Network', mobile: 'My Network', category: 'followers', Icon: PeopleOutlineRoundedIcon },
	{ label: 'Profile', mobile: 'Profile', category: 'myProfile', Icon: PersonOutlineRoundedIcon },
];

const UserAccountNavigation = ({ active }: { active: 'My Bookings' | 'Favorites' | 'My Articles' | 'My Network' | 'Profile' }) => {
	const { t } = useTranslation('common');
	const { t: memberT } = useTranslation('member');
	const router = useRouter();
	const activeLabel = router.query.category === 'followers' || router.query.category === 'followings' ? 'My Network' : active;
	return (
		<nav className="user-account-navigation" aria-label={t('User profile.Account navigation')} style={{ gridTemplateColumns: `repeat(${destinations.length}, minmax(0, 1fr))` }}>
			{destinations.map(({ label, mobile, category, Icon }) => (
				<Link
					passHref
					key={category}
					href={{ pathname: '/mypage', query: { category } }}
					aria-current={label === activeLabel ? 'page' : undefined}
				>
					<Icon aria-hidden="true" />
					<span className="user-profile-desktop-copy">
						{category === 'followers' ? memberT('My Network') : t(category === 'myArticles' ? 'My articles.Title' : `User profile.${label}`)}
					</span>
					<span className="user-profile-mobile-copy">
						{category === 'followers' ? memberT('My Network') : t(category === 'myArticles' ? 'My articles.Title' : `User profile.${mobile}`)}
					</span>
				</Link>
			))}
		</nav>
	);
};

export default UserAccountNavigation;
