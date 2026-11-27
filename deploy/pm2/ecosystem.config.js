const path = require('node:path');

// Paired Linux release: <root>/frontend and <root>/backend.
const releaseRoot = process.env.GYMFLOW_RELEASE_ROOT || '/opt/gymflow/current';
if (!path.posix.isAbsolute(releaseRoot)) throw new Error('GYMFLOW_RELEASE_ROOT must be an absolute Linux path');
const frontend = path.posix.join(releaseRoot, 'frontend');
const backend = path.posix.join(releaseRoot, 'backend');

const common = {
	interpreter: 'node', // Node 22 on the production PM2 user's PATH.
	exec_mode: 'fork',
	instances: 1,
	watch: false,
	autorestart: true,
	min_uptime: 10000,
	max_restarts: 5,
	restart_delay: 5000,
	kill_timeout: 90000,
	time: true,
	// Load each process's values from its own external file, not the operator shell.
	filter_env: [
		'MONGO_', 'SECRET_', 'AUTH_', 'GOOGLE_', 'NAVER_', 'UPLOAD_',
		'REACT_APP_', 'PORT_API', 'PORT_BATCH', 'BATCH_', 'NODE_OPTIONS', 'NODE_PATH',
	],
};

module.exports = {
	apps: [
		{
			...common,
			name: 'gymflow-frontend',
			cwd: frontend,
			script: path.posix.join(frontend, 'node_modules/next/dist/bin/next'),
			args: ['start', '--hostname', '127.0.0.1', '--port', '3000'],
			node_args: ['--env-file=/etc/gymflow/frontend.env'],
			env: { NODE_ENV: 'production', PORT: '3000' },
		},
		{
			...common,
			name: 'gymflow-api',
			cwd: backend,
			script: path.posix.join(backend, 'dist/apps/gymflow-api/main.js'),
			node_args: ['--env-file=/etc/gymflow/api.env'],
			env: {
				NODE_ENV: 'production',
				PORT_API: '3007',
				UPLOAD_ROOT: '/var/lib/gymflow/uploads',
			},
		},
		{
			...common,
			name: 'gymflow-batch',
			cwd: backend,
			script: path.posix.join(backend, 'dist/apps/gymflow-batch/main.js'),
			node_args: ['--env-file=/etc/gymflow/batch.env'],
			env: {
				NODE_ENV: 'production',
				PORT_BATCH: '3008',
				BATCH_DRAIN_TIMEOUT_MS: '30000',
				BATCH_SHUTDOWN_TIMEOUT_MS: '60000',
			},
		},
	],
};
