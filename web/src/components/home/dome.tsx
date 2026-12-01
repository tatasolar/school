import { useState } from 'react';
import { ArrowUpRight, BookOpen, Search } from 'lucide-react';
import { references } from '@/data/academy';
import { imageAssets } from '@/data/image-assets';

export function Dome() {
	const [query, setQuery] = useState('');
	const [category, setCategory] = useState('All');
	const [open, setOpen] = useState<string | null>(null);
	const filtered = references.filter(reference =>
		(category === 'All' || reference.category === category)
		&& `${reference.title} ${reference.body}`.toLowerCase().includes(query.toLowerCase()),
	);

	return (
		<section className="tool-page">
			<div className="tool-hero">
				<img src={imageAssets.solarModule.src} alt="Solar modules covering a rooftop" loading="lazy" />
				<div className="tool-hero-copy">
					<span className="eyebrow">KNOWLEDGE, WITHIN REACH</span>
					<h2>Welcome to The Dome.</h2>
					<p>Your field companion. The essentials, without the noise.</p>
				</div>
				<a className="photo-credit" href={imageAssets.solarModule.source} target="_blank" rel="noreferrer">
					Photo source
				</a>
			</div>
			<label className="search-box glass">
				<Search size={20} />
				<input
					aria-label="Search field references"
					placeholder="Search components, installation, policy…"
					value={query}
					onChange={event => setQuery(event.target.value)}
				/>
			</label>
			<div className="chips">
				{['All', 'Components', 'Installation', 'Design', 'Safety', 'Policy', 'Finance'].map(item => (
					<button className={category === item ? 'selected' : ''} onClick={() => setCategory(item)} key={item}>
						{item}
					</button>
				))}
			</div>
			<div className="reference-grid">
				{filtered.map(reference => (
					<article className="glass reference" key={reference.title}>
						<img
							className="reference-image"
							src={reference.image.src}
							alt={reference.alt}
							loading="lazy"
						/>
						<span className="eyebrow">{reference.category}</span>
						<h3>{reference.title}</h3>
						<p>{open === reference.title ? reference.body : `${reference.body.slice(0, 96)}…`}</p>
						<button onClick={() => setOpen(open === reference.title ? null : reference.title)}>
							{open === reference.title ? 'Close reference' : 'Read reference'}<ArrowUpRight size={17} />
						</button>
						<a className="photo-credit" href={reference.image.source} target="_blank" rel="noreferrer">
							<BookOpen size={12} /> Photo source
						</a>
					</article>
				))}
			</div>
			{!filtered.length && <p>No references found. Try another keyword or category.</p>}
		</section>
	);
}
