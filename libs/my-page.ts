const myPageCategories = [
	'myProfile',
	'myBookings',
	'myFavorites',
	'myArticles',
	'writeArticle',
	'editArticle',
	'followers',
	'followings',
	'trainerApplication',
	'trainerDashboard',
	'myPrograms',
	'addProgram',
	'trainerSchedule',
	'trainerReservations',
	'gymAccess',
	'recentlyVisited',
];

export function isMyPageCategory(value: unknown): boolean {
	return value == null || (typeof value === 'string' && myPageCategories.includes(value));
}
