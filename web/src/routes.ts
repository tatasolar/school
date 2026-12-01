import { type RouteConfig, index, route } from '@react-router/dev/routes';

export default [
	index('routes/home.tsx'),
	route('verify-email', 'routes/verify-email.tsx'),
	route('sitemap.xml', 'routes/sitemap.xml.ts'),
	route('robots.txt', 'routes/robots.txt.ts'),
	route('api/health', 'routes/api.health.ts'),
	route('api/auth/firebase', 'routes/api.auth.firebase.ts'),
	route('api/auth/verification-email', 'routes/api.auth.verification-email.ts'),
	route('api/auth/recovery-ticket', 'routes/api.auth.recovery-ticket.ts'),
	route('api/classroom/session', 'routes/api.classroom.session.ts'),
	route('api/integrated-ai/stream', 'routes/api.integrated-ai.stream.ts'), 
	route('api/*', 'routes/api.$.ts'),
] satisfies RouteConfig;
