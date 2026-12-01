import type { Route } from './+types/home';
import { seo } from '@/lib/seo';
import { AcademyShell } from '@/components/academy-shell';
import { imageAssets } from '@/data/image-assets';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Green Energy — The Interactive Solar Academy',description:'Learn solar with five AI instructor personas, practical field references, safety checklists and a live solar finance calculator.',image:imageAssets.solarArray.src,jsonLd:[{'@context':'https://schema.org','@type':'WebSite',name:'Green Energy Solar Academy'},{'@context':'https://schema.org','@type':'Organization',name:'Green Energy',description:'An interactive AI-powered solar training academy.'}]});}
export default function HomePage(){return <AcademyShell/>;}
