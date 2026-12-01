import { useEffect } from 'react';
import {
	data,
	isRouteErrorResponse,
	Links,
	Meta,
	Outlet,
	Scripts,
	ScrollRestoration,
} from 'react-router';
import type { Route } from './+types/root';
import stylesheet from '@/index.css?url';
import enhancementsStylesheet from '@/academy-enhancements.css?url';
import { CookieBanner } from '@/components/cookie-banner';
import { siteOrigin } from '@/lib/site-origin.server';
import { HorizonsPreviewScripts } from './horizons-preview-scripts';
import { getFirebaseAuth } from '@/lib/firebase.client';

export const links: Route.LinksFunction = () => [
	{ rel: 'stylesheet', href: stylesheet },
	{ rel: 'stylesheet', href: enhancementsStylesheet },
	{ rel: 'icon', href: '/Hfavicon.png', type: 'image/png', sizes: '1024x1024' },
	{ rel: 'preconnect', href: 'https://fonts.googleapis.com' },
	{
		rel: 'preconnect',
		href: 'https://fonts.gstatic.com',
		crossOrigin: 'anonymous',
	},
	{
		rel: 'stylesheet',
		href: 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap',
	},
];

/**
 * Publishes the site's public origin, which `seo()` reads to build canonical and
 * `og:url` tags, and advertises the sitemap to crawlers that read response
 * headers rather than HTML.
 *
 * A `meta` export can only reach server data through `matches`, and the `headers`
 * export cannot see loader data at all, so both have to travel this way.
 */
export function loader({ request }: Route.LoaderArgs) {
	const origin = siteOrigin(request);

	return data(
		{ origin },
		{ headers: { Link: `<${origin}/sitemap.xml>; rel="sitemap"; type="application/xml"` } },
	);
}

/**
 * A page route that exports `headers` replaces this one, so merge `parentHeaders`
 * there rather than returning only that route's own headers.
 */
export function headers({ loaderHeaders }: Route.HeadersArgs) {
	return loaderHeaders;
}

function ChatWidgetLoader() {
	useEffect(() => {
		const scriptUrl = import.meta.env.VITE_CHAT_WIDGET_SCRIPT_URL;
		const apiUrl = import.meta.env.VITE_CHAT_API_URL;
		const supabaseUrl = import.meta.env.VITE_SUPPORT_SUPABASE_URL;
		const supabaseAnonKey = import.meta.env.VITE_SUPPORT_SUPABASE_ANON_KEY;

		if (!scriptUrl || !apiUrl || !supabaseUrl || !supabaseAnonKey) {
			return;
		}

		window.PopatConfig = {
			...window.PopatConfig,
			apiUrl,
			supabaseUrl,
			supabaseAnonKey,
			getFirebaseIdToken: async () => {
				const user = getFirebaseAuth().currentUser;
				if (!user || !user.emailVerified) {
					throw new Error('Sign in with a verified academy account to use AI chat.');
				}
				return user.getIdToken();
			},
		};

		const script = document.createElement('script');
		script.src = scriptUrl;
		script.async = true;
		script.onerror = () => console.error('The support chat widget could not be loaded.');
		document.body.appendChild(script);

		return () => {
			script.remove();
			document.getElementById('popat-widget-root')?.remove();
		};
	}, []);

	return null;
}

export function Layout({ children }: { children: React.ReactNode }) {
	return (
		// suppressHydrationWarning absorbs attributes injected by browser extensions
		// and theme scripts before hydration; attribute-only, one element deep. Keep both.
		<html lang="en" suppressHydrationWarning>
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<Meta />
				<Links />
				<HorizonsPreviewScripts />
			</head>
			<body suppressHydrationWarning>
				<div id="root">{children}</div>
				<CookieBanner />
				<ScrollRestoration />
				<Scripts />
			</body>
		</html>
	);
}

export default function App() {
	return (
		<>
			<Outlet />
			<ChatWidgetLoader />
		</>
	);
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
	let message = 'Oops!';
	let details = 'An unexpected error occurred.';
	let stack: string | undefined;

	if (isRouteErrorResponse(error)) {
		message = error.status === 404 ? '404' : 'Error';
		details =
			error.status === 404
				? 'The requested page could not be found.'
				: error.statusText || details;
	} else if (import.meta.env.DEV && error && error instanceof Error) {
		details = error.message;
		stack = error.stack;
	}

	return (
		<main>
			<h1>{message}</h1>
			<p>{details}</p>
			{stack ? (
				<pre>
					<code>{stack}</code>
				</pre>
			) : null}
		</main>
	);
}
