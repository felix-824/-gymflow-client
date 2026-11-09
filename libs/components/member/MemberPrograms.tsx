import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import { Button, Pagination } from '@mui/material';
import { useTranslation } from 'next-i18next';
import { GET_PROGRAMS } from '../../../apollo/user/query';
import ProgramCard from '../program/ProgramCard';
import { Programs } from '../../types/program/program';
import { publicMemberId } from '../../public-member';

const MemberPrograms = ({ memberId }: { memberId: string }) => {
	const { t } = useTranslation('member');
	const [page, setPage] = useState(1);
	const limit = 5;
	const { data, loading, error, refetch } = useQuery<{ getPrograms: Programs }>(GET_PROGRAMS, {
		variables: { input: { page, limit, sort: 'createdAt', search: { memberId } } },
		skip: !publicMemberId(memberId),
		fetchPolicy: 'network-only',
		context: { handleErrorLocally: true },
		notifyOnNetworkStatusChange: true,
	});
	const programs = data?.getPrograms?.list ?? [];
	const total = data?.getPrograms?.metaCounter?.[0]?.total ?? 0;
	return (
		<section className="public-member-content public-member-programs" aria-labelledby="member-programs-title" aria-busy={loading}>
			<h2 id="member-programs-title">{t('Programs')}</h2>
			{loading ? <p className="public-member-state" role="status">{t('Loading programs')}</p> : error ? (
				<div className="public-member-state" role="alert"><p>{t('Programs error')}</p><Button onClick={() => void refetch().catch(() => undefined)}>{t('Try again')}</Button></div>
			) : programs.length === 0 ? <p className="public-member-state">{t('Programs empty')}</p> : (
				<>
					<div className="public-member-program-grid">{programs.map(program => <ProgramCard key={program._id} program={program} variant="discovery" />)}</div>
					{total > limit && <Pagination className="public-member-pagination" page={page} count={Math.ceil(total / limit)} onChange={(_, value) => setPage(value)} aria-label={t('Programs pages')} getItemAriaLabel={(type, value, selected) => type === 'page' ? t(selected ? 'Current page' : 'Go to page', { page: value }) : t(type === 'previous' ? 'Previous page' : 'Next page')} />}
				</>
			)}
		</section>
	);
};

export default MemberPrograms;
