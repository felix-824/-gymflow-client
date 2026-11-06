import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import { Button, Pagination } from '@mui/material';
import { GET_PROGRAMS } from '../../../apollo/user/query';
import ProgramCard from '../program/ProgramCard';
import { Programs } from '../../types/program/program';
import { publicMemberId } from '../../public-member';

const MemberPrograms = ({ memberId }: { memberId: string }) => {
	const [page, setPage] = useState(1);
	const limit = 5;
	const { data, loading, error, refetch } = useQuery<{ getPrograms: Programs }>(GET_PROGRAMS, {
		variables: { input: { page, limit, sort: 'createdAt', search: { memberId } } },
		skip: !publicMemberId(memberId),
		fetchPolicy: 'network-only',
		notifyOnNetworkStatusChange: true,
	});
	const programs = data?.getPrograms?.list ?? [];
	const total = data?.getPrograms?.metaCounter?.[0]?.total ?? 0;
	return (
		<section className="public-member-content public-member-programs" aria-labelledby="member-programs-title" aria-busy={loading}>
			<h2 id="member-programs-title">Programs</h2>
			{loading ? <p className="public-member-state" role="status">Loading programs…</p> : error ? (
				<div className="public-member-state" role="alert"><p>We couldn’t load these programs.</p><Button onClick={() => void refetch().catch(() => undefined)}>Try again</Button></div>
			) : programs.length === 0 ? <p className="public-member-state">No public programs to show yet.</p> : (
				<>
					<div className="public-member-program-grid">{programs.map(program => <ProgramCard key={program._id} program={program} variant="discovery" />)}</div>
					{total > limit && <Pagination className="public-member-pagination" page={page} count={Math.ceil(total / limit)} onChange={(_, value) => setPage(value)} aria-label="Programs pages" />}
				</>
			)}
		</section>
	);
};

export default MemberPrograms;
