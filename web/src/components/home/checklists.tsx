import { useState } from 'react';
import { PackageCheck, ShieldCheck } from 'lucide-react';
import { checklistItems } from '@/data/academy';
import { imageAssets } from '@/data/image-assets';
import { useAuth } from '@/hooks/use-auth';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';

export function Checklists({ onSignIn }: { onSignIn: () => void }) {
	const { user } = useAuth();
	const [kind, setKind] = useState<'rooftop' | 'warehouse'>('rooftop');
	const [checks, setChecks] = useState<Record<string, boolean>>({});
	const [status, setStatus] = useState('');
	const [busy, setBusy] = useState(false);
	const done = checklistItems[kind].filter((_, index) => checks[`${kind}-${index}`]).length;
	const photo = kind === 'rooftop' ? imageAssets.solarField : imageAssets.warehouse;
	const photoAlt = kind === 'rooftop'
		? 'Solar panels arranged in an open field'
		: 'Warehouse storage and dispatch area';

	async function persist(load: boolean) {
		if (!user) {
			onSignIn();
			return;
		}
		setBusy(true);
		setStatus('');
		try {
			const rows = await pb.collection('academy_checklists').getFullList({
				filter: pb.filter('owner = {:owner} && kind = {:kind}', { owner: user.id, kind }),
			});
			if (load) {
				setChecks(rows[0]?.checks || {});
				setStatus(rows.length ? 'Saved checklist loaded.' : 'No saved checklist yet.');
			} else {
				const data = { owner: user.id, kind, checks };
				if (rows[0]) {
					await pb.collection('academy_checklists').update(rows[0].id, { checks });
				} else {
					await pb.collection('academy_checklists').create(data);
				}
				setStatus('Checklist saved to your account.');
			}
		} catch (error) {
			setStatus(error instanceof Error ? error.message : 'Unable to save checklist.');
		} finally {
			setBusy(false);
		}
	}

	return (
		<section className="tool-page">
			<div className="tool-hero">
				<img src={photo.src} alt={photoAlt} loading="lazy" />
				<div className="tool-hero-copy">
					<span className="eyebrow">FIELD READINESS</span>
					<h2>Prepared is a state of mind.</h2>
					<p>Practical checks for the roof and the warehouse.</p>
				</div>
				<a className="photo-credit" href={photo.source} target="_blank" rel="noreferrer">
					Photo source
				</a>
			</div>
			<div className="chips">
				<button
					className={kind === 'rooftop' ? 'selected' : ''}
					onClick={() => {
						setKind('rooftop');
						setStatus('');
					}}
				>
					<ShieldCheck size={17} />Rooftop safety
				</button>
				<button
					className={kind === 'warehouse' ? 'selected' : ''}
					onClick={() => {
						setKind('warehouse');
						setStatus('');
					}}
				>
					<PackageCheck size={17} />Warehouse inventory
				</button>
			</div>
			<div className="glass checklist-panel">
				<div className="section-title">
					<h3>{kind === 'rooftop' ? 'Rooftop safety briefing' : 'Warehouse dispatch check'}</h3>
					<span>{done} / {checklistItems[kind].length} checked</span>
				</div>
				<progress value={done} max={checklistItems[kind].length} />
				{checklistItems[kind].map((item, index) => (
					<label className="check-row" key={item}>
						<input
							type="checkbox"
							checked={!!checks[`${kind}-${index}`]}
							onChange={event => setChecks({ ...checks, [`${kind}-${index}`]: event.target.checked })}
						/>
						<span>{item}</span>
						<small>{String(index + 1).padStart(2, '0')}</small>
					</label>
				))}
				<div className="button-row">
					<button className="primary" disabled={busy} onClick={() => void persist(false)}>
						{busy ? 'Working…' : 'Save checklist'}
					</button>
					<button disabled={busy} onClick={() => void persist(true)}>Load saved</button>
					<button onClick={() => setChecks({})}>Reset checks</button>
				</div>
				{status && <p role="status">{status}</p>}
				<p className="fine-print">
					Training aid, not a safety clearance. Follow local regulations and your qualified supervisor’s site-specific procedure.
				</p>
			</div>
		</section>
	);
}
