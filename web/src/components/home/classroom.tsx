import { useEffect, useRef, useState } from 'react';
import {
	ArrowUpRight,
	BookOpen,
	Cpu,
	ChartNoAxesCombined,
	Clock3,
	ImagePlus,
	Landmark,
	MessagesSquare,
	Play,
	RotateCcw,
	Search,
	Send,
	Sparkles,
	Wrench,
} from 'lucide-react';
import { AssistantError, sendMessage, loadChatHistory, clearChatHistory, type ChatMessage } from '@/api/integrated-ai-api';
import { ClassroomMediaGallery } from '@/components/home/classroom-media-gallery';
import { personas } from '@/data/academy';
import { imageAssets } from '@/data/image-assets';
import { useAuth } from '@/hooks/use-auth';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';

const icons = [Wrench, Cpu, Landmark, ChartNoAxesCombined, MessagesSquare];

const learnerQuestion = (value: string) =>
	value.replace(/^Selected instructor persona:[\s\S]*?Learner question:\s*/i, '').trim();

function AssistantContent({ text }: { text: string }) {
	return (
		<div className="assistant-formatted">
			{text.split('\n').map((line, index) => {
				const bullet = line.match(/^\s*(?:[-*]|\d+\.)\s+/);
				const heading = line.match(/^#{1,3}\s+(.+)/);
				const value = heading?.[1] ?? (bullet ? line.slice(bullet[0].length) : line);
				const parts = value.split(/(\*\*[^*]+\*\*)/g).map((part, partIndex) =>
					part.startsWith('**') && part.endsWith('**')
						? <strong key={partIndex}>{part.slice(2, -2)}</strong>
						: part,
				);

				if (!line.trim()) return <br key={index} />;
				if (bullet) return <p className="assistant-bullet" key={index}><span aria-hidden="true">•</span>{parts}</p>;
				if (heading) return <strong className="assistant-heading" key={index}>{parts}</strong>;

				return <p key={index}>{parts}</p>;
			})}
		</div>
	);
}

type SessionStatus = 'online' | 'offline' | 'idle';

export function Classroom({ onSignIn, onSessionStatus }: { onSignIn: () => void; onSessionStatus?: (status: SessionStatus) => void }) {
	const auth = useAuth();
	const [persona, setPersona] = useState(0);
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [text, setText] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [historyBusy, setHistoryBusy] = useState(false);
	const [files, setFiles] = useState<File[]>([]);
	const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
	const [sessionError, setSessionError] = useState('');
	const [sessionExpired, setSessionExpired] = useState(false);
	const [remainingSeconds, setRemainingSeconds] = useState(60 * 60);
	const end = useRef<HTMLDivElement>(null);
	const controller = useRef<AbortController | null>(null);

	useEffect(() => {
		let alive = true;

		setSessionExpiresAt(null);
		setSessionError('');
		setSessionExpired(false);

		if (auth.isAuthed) {
			fetch('/api/classroom/session', {
				method: 'POST',
				headers: pb.authStore.isValid ? { Authorization: `Bearer ${pb.authStore.token}` } : {},
			})
				.then(async response => {
					const body = await response.json() as { startedAt?: number; expiresAt?: number; error?: string };

					if (!response.ok || !body.expiresAt) {
						throw new Error(body.error ?? 'Could not start your one-hour classroom session.');
					}

					if (alive) {
						setSessionExpiresAt(body.expiresAt);
						setRemainingSeconds(Math.max(0, Math.ceil((body.expiresAt - Date.now()) / 1000)));
					}
				})
				.catch(error => {
					if (alive) setSessionError(error instanceof Error ? error.message : 'Could not start your classroom session.');
				});
		}

		if (auth.isAuthed) {
			setHistoryBusy(true);
			loadChatHistory()
				.then(history => {
					if (alive) setMessages(history);
				})
				.catch(() => {
					if (alive) setError('Could not load your history. Please try again.');
				})
				.finally(() => {
					if (alive) setHistoryBusy(false);
				});
		} else {
			setMessages([]);
		}

		const refresh = () => {
			if (pb.authStore.isValid) void pb.collection('users').authRefresh().catch(() => {});
		};
		refresh();
		window.addEventListener('focus', refresh);

		return () => {
			alive = false;
			window.removeEventListener('focus', refresh);
		};
	}, [auth.isAuthed]);

	useEffect(() => {
		if (!sessionExpiresAt || sessionExpired) return;

		const updateRemaining = () => {
			const remaining = Math.max(0, Math.ceil((sessionExpiresAt - Date.now()) / 1000));
			setRemainingSeconds(remaining);

			if (remaining === 0) {
				setSessionExpired(true);
				controller.current?.abort();
			}
		};

		updateRemaining();
		const timer = window.setInterval(updateRemaining, 1000);

		return () => window.clearInterval(timer);
	}, [sessionExpiresAt, sessionExpired]);

	useEffect(() => {
		onSessionStatus?.(
			sessionExpired ? 'offline' : sessionExpiresAt && !sessionError ? 'online' : auth.isAuthed ? 'idle' : 'idle',
		);
	}, [auth.isAuthed, onSessionStatus, sessionError, sessionExpired, sessionExpiresAt]);

	useEffect(() => {
		end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
	}, [messages]);

	useEffect(() => () => controller.current?.abort(), []);

	async function send(value: string) {
		if (!auth.isAuthed) {
			onSignIn();
			return;
		}
		if (sessionExpired) {
			setError('Today’s AI tutoring session has concluded. The AI chat is unavailable until the next session.');
			return;
		}
		if (!sessionExpiresAt || sessionError) {
			setError(sessionError || 'Your classroom session is still starting. Please wait a moment and try again.');
			return;
		}
		if (!value.trim() || busy) return;

		setError('');
		setBusy(true);
		setText('');
		setMessages(current => [
			...current,
			{ role: 'user', content: value },
			{ role: 'assistant', content: '' },
		]);
		controller.current = new AbortController();

		try {
			await sendMessage({
				text: `Selected instructor persona: ${personas[persona].name}. Learner question: ${value}`,
				images: files,
				signal: controller.current.signal,
				onText: chunk => setMessages(current => {
					const next = [...current];
					const last = next[next.length - 1];
					next[next.length - 1] = { ...last, content: last.content + chunk };
					return next;
				}),
				onImage: url => setMessages(current => {
					const next = [...current];
					const last = next[next.length - 1];
					next[next.length - 1] = { ...last, images: [...(last.images ?? []), url] };
					return next;
				}),
			});
			setFiles([]);
		} catch (sendError) {
			if (!(sendError instanceof Error && sendError.name === 'AbortError')) {
				setError(sendError instanceof Error ? sendError.message : 'Unable to reach your instructor. Please try again.');
				if (sendError instanceof AssistantError && sendError.status === 410) setSessionExpired(true);
			}
			setMessages(current => current[current.length - 1]?.content ? current : current.slice(0, -1));
		} finally {
			setBusy(false);
		}
	}

	async function clear() {
		if (!auth.isAuthed) return;
		try {
			await clearChatHistory();
			setMessages([]);
		} catch {
			setError('Could not clear history. Try again.');
		}
	}

	async function verify() {
		try {
			await pb.collection('users').requestVerification(String(auth.user?.email));
			setError('Verification email sent. Check your inbox and spam folder.');
		} catch (verificationError) {
			setError(verificationError instanceof Error
				? `Could not resend verification: ${verificationError.message}`
				: 'Could not resend verification. Check the SMTP settings and try again.');
		}
	}

	const currentPersona = personas[persona];
	const PersonaIcon = icons[persona];
	const canSend = auth.isAuthed && Boolean(auth.user?.verified) && Boolean(sessionExpiresAt) && !sessionExpired && !sessionError;
	const canChooseDrill = !busy && !auth.isLoading && !sessionExpired && !sessionError && (!auth.isAuthed || Boolean(sessionExpiresAt));
	const remainingLabel = `${String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:${String(remainingSeconds % 60).padStart(2, '0')}`;
	const offlineMessage = 'Today’s AI tutoring session has concluded. The AI chat will be unavailable until the next session, but you can still access the study materials and media galleries.';

	return (
		<section className="classroom">
			<div className="page-intro">
				<div>
					<span className="eyebrow">THE INTERACTIVE CLASSROOM</span>
					<h1>A brighter way to learn.</h1>
					<p>Not another course. A conversation that takes you further.</p>
				</div>
				<div className={`live-badge ${sessionExpired ? 'class-offline' : ''}`}>
					<span />
					{sessionExpired
						? 'Class Over / Server Offline'
						: sessionError
							? 'Class session unavailable'
							: sessionExpiresAt
								? `Agent: Online · ${remainingLabel}`
								: auth.isAuthed ? 'Starting class session…' : 'Sign in to start class'}
				</div>
			</div>

			<div className="classroom-grid">
				<div className="main-classroom">
					<div className="welcome-cover">
						<img src={imageAssets.solarArray.src} alt="Rows of solar panels catching the sunlight" fetchPriority="high" />
						<div className="cover-shade" />
						<div className="cover-copy">
							<span className="eyebrow">KNOWLEDGE INTO REAL-WORLD IMPACT</span>
							<h2>Learn solar.<br />Build tomorrow.</h2>
							<p>Your expertise starts with a question.</p>
						</div>
						<span className="cover-label"><Sparkles size={15} />THE FUTURE IS IN YOUR HANDS</span>
						<a className="photo-credit" href={imageAssets.solarArray.source} target="_blank" rel="noreferrer">
							Photo source
						</a>
					</div>

					<section className="active-class-overview glass">
						<div className="classroom-section-heading">
							<div>
								<span className="eyebrow">ACTIVE CLASS · INDIA ROOFTOP SOLAR</span>
								<h2>{currentPersona.name}</h2>
								<p>{currentPersona.description}</p>
							</div>
							<div className="session-clock"><Clock3 size={17} /><span>{sessionExpired ? 'Session complete' : sessionExpiresAt ? `${remainingLabel} left` : '60-minute class'}</span></div>
						</div>
						<div className="classroom-topic-list">
							<span><BookOpen size={15} /> Technical curriculum</span>
							<span>Site survey & fall protection</span>
							<span>PV modules, strings & inverter checks</span>
							<span>Earthing, surge protection & commissioning</span>
							<span>PM Surya Ghar, DISCOM & financing</span>
						</div>
						<div className="quick-drills">
							<strong>Quick drills for this role</strong>
							<div>
								{currentPersona.drills.map(question => (
									<button key={question} disabled={!canChooseDrill} onClick={() => void send(question)}>
										{question}<ArrowUpRight size={14} />
									</button>
								))}
							</div>
						</div>
					</section>

					<section className="popat-support-panel glass" aria-labelledby="popat-support-title">
						<div className="popat-support-heading">
							<div>
								<span className="eyebrow">CLASSROOM SUPPORT</span>
								<h2 id="popat-support-title">Chat with Agent Support</h2>
								<p>Get help with Academy access, account questions, and support requests.</p>
							</div>
							<img src="/popat-ai-support/AI_agent.svg" alt="" aria-hidden="true" />
						</div>
						<iframe
							className="popat-support-frame"
							src="/popat-ai-support/?embed=classroom"
							title="Agent Support chat"
							loading="lazy"
						/>
					</section>

					{auth.isAuthed && auth.user && !auth.user.verified && (
						<div className="verification-notice" role="status">
							<div>
								<strong>Verify your email to unlock AI tutoring.</strong>
								<p>Open the link sent to {auth.user.email}. If it is missing, check spam or request another message.</p>
							</div>
							<button disabled={busy} onClick={() => void verify()}>Resend verification</button>
						</div>
					)}

					<div className="glass conversation">
						<div className="conversation-head">
							<span className="instructor-icon"><PersonaIcon size={21} /></span>
							<div><strong>{currentPersona.name}</strong><span>Your personal AI instructor</span></div>
							<button title="Start a new session" aria-label="Clear conversation" disabled={busy} onClick={clear}>
								<RotateCcw size={18} />
							</button>
						</div>
						<div className="messages" aria-live="polite">
							{historyBusy ? (
								<p>Loading your classroom…</p>
							) : !messages.length ? (
								<div className="hello">
									<span className="eyebrow">LET’S GET STARTED</span>
									<h3>Big ambitions. First questions.</h3>
									<p>I’m your {currentPersona.name.toLowerCase()}. {currentPersona.description} What would you like to explore?</p>
									<div className="suggestions">
										{[currentPersona.question, 'Generate an image of a solar inverter', 'Explain how a solar panel works'].map(question => (
											<button disabled={!canChooseDrill} key={question} onClick={() => void send(question)}>
												{question}<ArrowUpRight size={15} />
											</button>
										))}
									</div>
								</div>
							) : (
								messages.map((message, index) => {
									const question = message.role === 'assistant'
										? messages.slice(0, index).reverse().find(item => item.role === 'user')?.content
										: undefined;
									const searchQuery = question ? learnerQuestion(question) : '';
									const encodedQuery = encodeURIComponent(searchQuery);

									return (
										<div className={`message ${message.role}`} key={index}>
											<small>{message.role === 'user' ? 'YOU' : 'GREEN ENERGY INSTRUCTOR'}</small>
											{message.role === 'assistant'
												? <AssistantContent text={message.content || (busy ? 'Thinking · images may take a moment…' : '')} />
												: <div>{message.content}</div>}
											{message.images?.map(url => (
												<img src={url} alt="Educational solar component illustration" key={url} />
											))}
											{message.role === 'assistant' && message.content.trim() && searchQuery && (
												<div className="chat-resources" aria-label="Search results for your question">
													<span>Explore this topic · search results may change</span>
													<a href={`https://www.youtube.com/results?search_query=${encodedQuery}`} target="_blank" rel="noreferrer">
														<Play size={14} />YouTube videos
													</a>
													<a href={`https://www.google.com/search?q=${encodedQuery}`} target="_blank" rel="noreferrer">
														<Search size={14} />Google web results
													</a>
												</div>
											)}
										</div>
									);
								})
							)}
							{sessionError && <div className="session-error" role="alert">{sessionError}</div>}
							{sessionExpired && <div className="class-session-over" role="status">{offlineMessage}</div>}
							<div ref={end} />
						</div>

						{error && (
							<div className="chat-error" role="alert">
								{error}
								{auth.user && !auth.user.verified && <button onClick={() => void verify()}>Resend verification</button>}
							</div>
						)}
						<form
							className="composer"
							onSubmit={event => {
								event.preventDefault();
								void send(text);
							}}
						>
							<label className="attachment" title="Upload a component photo">
								<ImagePlus size={19} />
								<input
									type="file"
									aria-label="Attach component images"
									accept="image/png,image/jpeg,image/webp"
									multiple
									disabled={busy || !canSend}
									onChange={event => setFiles(Array.from(event.target.files ?? []).slice(0, 5))}
								/>
							</label>
							<input
								aria-label="Message your instructor"
								placeholder={`Ask your ${currentPersona.name.toLowerCase()}…`}
								value={text}
								disabled={busy || !canSend}
								onChange={event => setText(event.target.value)}
							/>
							<button className="send" disabled={busy || !canSend || !text.trim()} aria-label="Send message"><Send size={18} /></button>
						</form>
						<div className="composer-note">
							<span>{sessionExpired ? 'Study materials and media remain available below.' : files.length ? `${files.length} image(s) attached` : 'Ask. Explore. Practice. Repeat.'}</span>
							<span>{sessionExpiresAt && !sessionExpired ? `Session ends in ${remainingLabel}.` : 'AI can make mistakes. Verify critical details.'}</span>
						</div>
					</div>
				</div>

				<aside className="instructor-rail">
					<div className="section-title"><h3>Your expert panel</h3><span>05 PERSONAS</span></div>
					<p className="rail-intro">The right perspective, at the right time.</p>
					<div className="persona-list">
						{personas.map((item, index) => {
							const ItemIcon = icons[index];
							return (
								<button
									key={item.name}
									disabled={busy || sessionExpired}
									className={`persona glass ${persona === index ? 'active' : ''}`}
									onClick={() => setPersona(index)}
								>
									<span className="persona-icon"><ItemIcon size={22} /></span>
									<span><strong>{item.name}</strong><small>{item.tag}</small></span>
									{persona === index ? <span className="persona-dot" /> : <ArrowUpRight size={16} />}
								</button>
							);
						})}
					</div>
					<div className="glass learning-note">
						<Sparkles size={22} />
						<span className="eyebrow">BUILT AROUND YOU</span>
						<h3>One classroom.<br />Endless possibilities.</h3>
						<p>Switch perspectives, visualize components, and learn by doing — at your own pace.</p>
						<div><span>PERSONALIZED</span><span>INTERACTIVE</span></div>
					</div>
					<div className="field-note">
						<span className="eyebrow">A NOTE FROM THE FIELD</span>
						<p>“The best way to understand solar is to ask better questions.”</p>
						<span>THE GREEN ENERGY APPROACH</span>
					</div>
				</aside>
			</div>
			<ClassroomMediaGallery />
		</section>
	);
}
