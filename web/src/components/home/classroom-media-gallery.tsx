import { useState } from 'react';
import { ArrowUpRight, BookOpen, Play } from 'lucide-react';
import { imageAssets } from '@/data/image-assets';

const gallery = [
	{
		id: 'field',
		label: 'Field installation & erection',
		description: 'Mounting structures, roof survey, safe erection and connector workflows.',
		image: imageAssets.solarField,
		alt: 'Solar array illustrating rooftop and field installation concepts',
		videoId: 'wLuaHT33vIs',
		videoTitle: 'L feet solar mounting installation 3D demo',
		videoChannel: 'TOP Solar Mounting',
		videoSource: 'https://www.youtube.com/watch?v=wLuaHT33vIs',
	},
	{
		id: 'inverters',
		label: 'Circuit boards & inverters',
		description: 'Inverter basics, string polarity checks and DC testing concepts.',
		image: imageAssets.electronics,
		alt: 'Close-up of electronics and circuit components',
		videoId: 'FWT9J3ArYVQ',
		videoTitle: 'Testing a Solar PV DC String using the Seaward PV200',
		videoChannel: 'MBC Renewables Ltd',
		videoSource: 'https://www.youtube.com/watch?v=FWT9J3ArYVQ',
	},
	{
		id: 'finance',
		label: 'Finance & loans',
		description: 'Compare loan assumptions, EMI, lifecycle costs and payback transparently.',
		image: imageAssets.finance,
		alt: 'Financial planning documents and calculator',
		videoId: 'dPhG9OWqH9Y',
		videoTitle: 'PM Surya Ghar loan guide',
		videoChannel: 'SolarSquare',
		videoSource: 'https://www.youtube.com/watch?v=dPhG9OWqH9Y',
	},
	{
		id: 'portal',
		label: 'Subsidy portal registration',
		description: 'Consumer application steps and documents to verify with official sources.',
		image: imageAssets.solarArray,
		alt: 'Solar panels representing a rooftop subsidy application',
		videoId: 'ybAm15bn6ok',
		videoTitle: 'PM Surya Ghar: consumer application walkthrough',
		videoChannel: 'MNRE India',
		videoSource: 'https://www.youtube.com/watch?v=ybAm15bn6ok',
	},
];

export function ClassroomMediaGallery() {
	const [activeVideo, setActiveVideo] = useState<string | null>(null);

	return (
		<section className="classroom-gallery" aria-labelledby="classroom-gallery-title">
			<div className="classroom-section-heading">
				<div>
					<span className="eyebrow">WATCH, REVIEW, PRACTICE</span>
					<h2 id="classroom-gallery-title">Technical media gallery</h2>
					<p>Photos are locally bundled; videos load from YouTube only when you choose to play them.</p>
				</div>
				<a href="https://pmsuryaghar.gov.in/" target="_blank" rel="noreferrer">
					Official portal <ArrowUpRight size={15} />
				</a>
			</div>
			<div className="classroom-gallery-grid">
				{gallery.map(item => (
					<article className="glass classroom-media-card" key={item.id}>
						<img className="classroom-media-image" src={item.image.src} alt={item.alt} loading="lazy" />
						<div className="classroom-media-copy">
							<span className="eyebrow">{item.label}</span>
							<p>{item.description}</p>
							<a className="classroom-photo-source" href={item.image.source} target="_blank" rel="noreferrer">
								<BookOpen size={13} /> Image source
							</a>
						</div>
						{activeVideo === item.id ? (
							<iframe
								className="classroom-video"
								src={`https://www.youtube-nocookie.com/embed/${item.videoId}?autoplay=1&rel=0`}
								title={item.videoTitle}
								allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
								referrerPolicy="strict-origin-when-cross-origin"
								allowFullScreen
							/>
						) : (
							<div className="classroom-video-prompt">
								<button onClick={() => setActiveVideo(item.id)} aria-label={`Play ${item.videoTitle}`}>
									<Play size={18} fill="currentColor" />
									<span>Load video</span>
								</button>
							</div>
						)}
						<a className="classroom-video-source" href={item.videoSource} target="_blank" rel="noreferrer">
							{item.videoTitle} · {item.videoChannel} <ArrowUpRight size={14} />
						</a>
					</article>
				))}
			</div>
			<p className="gallery-disclaimer">
				Video creators and lenders may update content or terms. Verify electrical work with qualified professionals
				and confirm current scheme rules, subsidy eligibility and loan rates with official sources.
			</p>
		</section>
	);
}
