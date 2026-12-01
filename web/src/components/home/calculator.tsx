import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { imageAssets } from '@/data/image-assets';

const money = (value: number) =>
	new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);

const inputLabels = [
	'Usable roof area (sq ft)',
	'System cost (₹ / kW)',
	'Subsidy assumption (₹)',
	'Annual loan interest (%)',
	'Loan term (years)',
	'Electricity tariff (₹ / kWh)',
	'Annual generation (kWh / kW)',
];

export function Calculator() {
	const [values, setValues] = useState({
		area: 300,
		cost: 60000,
		subsidy: 78000,
		interest: 8.5,
		years: 5,
		tariff: 8,
		yield: 1400,
	});
	const capacity = values.area / 100;
	const gross = capacity * values.cost;
	const net = Math.max(0, gross - values.subsidy);
	const monthlyRate = values.interest / 1200;
	const months = values.years * 12;
	const emi = net === 0
		? 0
		: monthlyRate === 0
			? net / months
			: net * monthlyRate * Math.pow(1 + monthlyRate, months) / (Math.pow(1 + monthlyRate, months) - 1);
	const savings = capacity * values.yield * values.tariff;
	const interest = emi * months - net;
	const results = [
		['Net investment', money(net)],
		['Monthly EMI', money(emi)],
		['Total loan interest', money(interest)],
		['Annual energy savings', money(savings)],
		['Simple payback', savings ? `${(net / savings).toFixed(1)} years` : 'Not available'],
		['25-year simple ROI', net ? `${((25 * savings - net) / net * 100).toFixed(0)}%` : 'Not available'],
	];

	return (
		<section className="tool-page">
			<div className="tool-hero">
				<img src={imageAssets.finance.src} alt="Financial planning documents and a calculator on a desk" loading="lazy" />
				<div className="tool-hero-copy">
					<span className="eyebrow">SOLAR FINANCIAL LAB</span>
					<h2>Good energy. Clear numbers.</h2>
					<p>Explore the economics of a rooftop project in real time.</p>
				</div>
				<a className="photo-credit" href={imageAssets.finance.source} target="_blank" rel="noreferrer">
					Photo source
				</a>
			</div>
			<div className="calculator-grid">
				<div className="glass tool-panel">
					{(Object.keys(values) as (keyof typeof values)[]).map((key, index) => (
						<label key={key}>
							{inputLabels[index]}
							<input
								type="number"
								value={values[key]}
								min={key === 'years' ? 1 : 0}
								max={key === 'years' ? 30 : key === 'interest' ? 100 : 10000000}
								step={key === 'interest' || key === 'tariff' ? 0.1 : 1}
								onChange={event => setValues({
									...values,
									[key]: Math.max(
										key === 'years' ? 1 : 0,
										Math.min(
											key === 'years' ? 30 : key === 'interest' ? 100 : 10000000,
											Number(event.target.value),
										),
									),
								})}
							/>
						</label>
					))}
				</div>
				<div className="glass finance-results">
					<span className="eyebrow">YOUR PROJECT ESTIMATE</span>
					<h3>{capacity.toFixed(1)} <small>kW capacity</small></h3>
					<dl>
						{results.map(([label, value]) => (
							<div key={label}><dt>{label}</dt><dd>{value}<ArrowUpRight size={14} /></dd></div>
						))}
					</dl>
					<p>
						Illustrative only. Assumes 100 sq ft/kW, full financing of net cost, fixed generation and tariff.
						ROI excludes interest, maintenance, degradation and replacement costs. Enter your verified subsidy;
						this tool does not determine eligibility.
					</p>
				</div>
			</div>
		</section>
	);
}
