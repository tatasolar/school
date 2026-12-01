import { useState } from 'react';
import {
	ArrowUpRight,
	Calculator as CalculatorIcon,
	ChevronRight,
	LayoutDashboard,
	LogOut,
	Orbit,
	ShieldCheck,
	Volume2,
	VolumeX,
	Sun,
} from 'lucide-react';
import { AuthPanel } from '@/components/auth-panel';
import { Calculator } from '@/components/home/calculator';
import { Checklists } from '@/components/home/checklists';
import { Classroom } from '@/components/home/classroom';
import { Dome } from '@/components/home/dome';
import { imageAssets } from '@/data/image-assets';
import { useAuth } from '@/hooks/use-auth';
import { openCookiePreferences } from '@/lib/cookie-consent';

export function AcademyShell() {
	const [tab, setTab] = useState('Classroom');
	const [authOpen, setAuthOpen] = useState(false);
	const [sound, setSound] = useState(false);
	const [classStatus, setClassStatus] = useState<'online' | 'offline' | 'idle'>('idle');
	const auth = useAuth();

	if (auth.isExpired) {
		return (
			<main className="account-not-found" role="main">
				<section>
					<span className="eyebrow">THE SOLAR ACADEMY</span>
					<h1>404</h1>
					<p>The Academy page could not be found.</p>
				</section>
			</main>
		);
	}

	if (auth.isLoading) {
		return (
			<main className="academy-loading" role="status" aria-label="Loading the Academy">
				<span className="eyebrow">THE SOLAR ACADEMY</span>
			</main>
		);
	}

	if (!auth.isAuthed) {
		return (
			<main className="account-gate">
				<section>
					<img src={imageAssets.logo.src} alt="Tata Power Solar Academy" />
					<span className="eyebrow">THE SOLAR ACADEMY</span>
					<h1>Your solar learning starts here.</h1>
					<p>Create an account or sign in to access the Academy. New accounts include 15 days of access.</p>
					{auth.authError && <p role="status">{auth.authError}</p>}
					<button className="account-button" onClick={() => setAuthOpen(true)}>
						Sign in or create an account <ArrowUpRight size={16} />
					</button>
				</section>
				{authOpen && <AuthPanel onClose={() => setAuthOpen(false)} />}
			</main>
		);
	}

	function feedback() {
		if (!sound) {
			return;
		}

		const ctx = new AudioContext();
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.connect(gain);
		gain.connect(ctx.destination);
		osc.frequency.value = 660;
		gain.gain.setValueAtTime(0.025, ctx.currentTime);
		gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
		osc.start();
		osc.stop(ctx.currentTime + 0.12);
		osc.onended = () => void ctx.close();
	}

	const navigation = [
		{ name: 'Classroom', icon: LayoutDashboard },
		{ name: 'The Dome', icon: Orbit },
		{ name: 'Field checklists', icon: ShieldCheck },
		{ name: 'Solar calculator', icon: CalculatorIcon },
	];

	return (
		<div className="academy-app">
			<aside className="sidebar">
				<a className="brand" href="/">
					<span className="brand-mark">
						<img src={imageAssets.logo.src} alt="Tata Power Solar Academy" />
					</span>
					<span className="brand-copy">
						<small className="brand-subtitle">THE SOLAR ACADEMY</small>
					</span>
				</a>
				<span className="nav-label">YOUR LEARNING SPACE</span>
				<nav>
					{navigation.map(({ name, icon: Icon }) => (
						<button
							key={name}
							className={tab === name ? 'nav-active' : ''}
							onClick={() => {
								setTab(name);
								if (name !== 'Classroom') setClassStatus('idle');
								feedback();
							}}
						>
							<Icon size={20} />
							<span>{name}</span>
							{tab === name && <ChevronRight size={15} />}
						</button>
					))}
				</nav>
				<div className="sidebar-bottom">
					<div className="sidebar-message">
						<Sun size={25} />
						<p>Powering a new<br />generation of experts.</p>
						<small>LEARN WITH PURPOSE.</small>
					</div>
					<button className="sound-toggle" onClick={() => setSound(!sound)}>
						{sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
						Audio feedback {sound ? 'on' : 'off'}
					</button>
					<button className="cookie-link" onClick={openCookiePreferences}>Cookie settings</button>
					<small>© 2026 Green Energy</small>
				</div>
			</aside>
			<div className="app-body">
				<header className="topbar">
					<div className="breadcrumb">Academy <ChevronRight size={14} /><strong>{tab}</strong></div>
					<div className="top-actions">
						<span className={`agent-status ${classStatus}`}>
							<span />
							{classStatus === 'offline' ? 'Class Over / Server Offline' : classStatus === 'online' ? 'Agent: Online' : 'AI classroom'}
						</span>
						{auth.isLoading ? (
							<span>Loading…</span>
						) : auth.isAuthed ? (
							<>
								<span className="account-label">{auth.user?.email}</span>
								<button aria-label="Sign out" onClick={auth.logout}><LogOut size={19} /></button>
							</>
						) : (
							<button className="account-button" onClick={() => setAuthOpen(true)}>
								Enter the academy <ArrowUpRight size={16} />
							</button>
						)}
					</div>
				</header>
				<main key={tab} className="content">
					{tab === 'Classroom' ? (
						<Classroom onSignIn={() => setAuthOpen(true)} onSessionStatus={setClassStatus} />
					) : tab === 'The Dome' ? (
						<Dome />
					) : tab === 'Field checklists' ? (
						<Checklists onSignIn={() => setAuthOpen(true)} />
					) : (
						<Calculator />
					)}
				</main>
				<footer className="app-footer">
					<span><span className="status-dot" />A smarter path to a sustainable future.</span>
					<span>GREEN ENERGY / THE SOLAR ACADEMY</span>
				</footer>
			</div>
			{authOpen && <AuthPanel onClose={() => setAuthOpen(false)} />}
		</div>
	);
}
