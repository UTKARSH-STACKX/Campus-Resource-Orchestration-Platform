import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowRight, ArrowUpRight, Building2, CalendarClock, ChevronDown, Cpu, Dumbbell, Filter, FlaskConical, Monitor, Package, Projector, Search, Users, X } from 'lucide-react';
import { endpoints } from '../lib/api';
import { titleCase } from '../lib/format';
import type { Resource, ResourceType } from '../lib/types';
import { Card, EmptyState, LoadingBlock, PageHeader, SearchBox, StatusBadge } from '../components/ui';

const categories: {label:string;value:string;icon:ReactNode}[] = [
  {label:'All resources',value:'',icon:<Package size={16}/>},
  {label:'Computer labs',value:'COMPUTER_LAB',icon:<Monitor size={16}/>},
  {label:'Classrooms',value:'CLASSROOM',icon:<Users size={16}/>},
  {label:'Seminar halls',value:'SEMINAR_HALL',icon:<Users size={16}/>},
  {label:'GPU workstations',value:'GPU_WORKSTATION',icon:<Cpu size={16}/>},
  {label:'Sports facilities',value:'SPORTS_FACILITY',icon:<Dumbbell size={16}/>},
  {label:'Study rooms',value:'STUDY_ROOM',icon:<Building2 size={16}/>},
  {label:'Projectors',value:'PROJECTOR',icon:<Projector size={16}/>},
  {label:'Event equipment',value:'EVENT_EQUIPMENT',icon:<Package size={16}/>},
];

export default function ResourcesPage() {
  const [params,setParams]=useSearchParams();
  const [search,setSearch]=useState(params.get('q')||'');
  const [building,setBuilding]=useState(params.get('building')||'');
  useEffect(() => {
    setSearch(params.get('q') || '');
    setBuilding(params.get('building') || '');
  }, [params]);
  const [minCapacity,setMinCapacity]=useState('');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const type=params.get('type')||'';
  const query=useQuery({
    queryKey:['resources',search,type,building,minCapacity],
    queryFn:()=>{
      const p=new URLSearchParams();p.set('page','1');p.set('pageSize','50');
      if(search.trim())p.set('q',search.trim());if(type)p.set('type',type);if(building.trim())p.set('building',building.trim());if(minCapacity)p.set('minCapacity',minCapacity);
      return endpoints.resources(`?${p.toString()}`);
    },
  });
  const count=query.data?.total??0;
  const selectedLabel=categories.find((c)=>c.value===type)?.label||'All resources';
  const setType=(value:string)=>{const next=new URLSearchParams(params);if(value)next.set('type',value);else next.delete('type');setParams(next);};
  const clearFilters=()=>{setSearch('');setBuilding('');setMinCapacity('');setParams({});};
  return <div className="page-stack">
    <PageHeader eyebrow="RESOURCE DIRECTORY" title="Discover resources" description="Find the right space or equipment for your next class, project or campus event." actions={<div className="catalogue-count"><span className="online-dot"/>{count} resources listed</div>}/>
    <div className="resource-search-hero"><div><div className="eyebrow">FIND YOUR SPACE</div><h2>What are you looking for?</h2><p>Search by resource name, feature, building or equipment.</p></div><div className="search-hero-box"><SearchBox value={search} onChange={setSearch} placeholder="Try “Computer Lab”, “projector”, “GPU”..."/><button className={`filter-trigger ${filtersOpen?'on':''}`} onClick={()=>setFiltersOpen((v)=>!v)}><Filter size={16}/> Filters <ChevronDown size={14}/></button></div></div>
    {filtersOpen && <Card className="advanced-filter-row"><label className="form-field"><span>Building</span><input className="input" value={building} onChange={e=>setBuilding(e.target.value)} placeholder="Any building"/></label><label className="form-field"><span>Minimum capacity</span><input className="input" type="number" min="1" value={minCapacity} onChange={e=>setMinCapacity(e.target.value)} placeholder="Any size"/></label><ButtonLinkReset onClear={clearFilters}/></Card>}
    <div className="catalogue-layout">
      <aside className="category-sidebar"><div className="category-heading"><span>RESOURCE TYPE</span><span>{categories.length-1}</span></div>{categories.map((cat)=><button key={cat.value||'all'} className={`category-filter ${type===cat.value?'selected':''}`} onClick={()=>setType(cat.value)}>{cat.icon}<span>{cat.label}</span>{type===cat.value&&<i/>}</button>)}<div className="category-info"><div className="category-info-icon"><CalendarClock size={16}/></div><strong>Availability, made clear</strong><p>Every resource shows its current booking mode, capacity and operating details.</p></div></aside>
      <section className="catalogue-results"><div className="results-toolbar"><div><strong>{selectedLabel}</strong><span>{query.data?`${count} matching resources`:'Loading catalogue'}</span></div><div className="sort-select">Recently updated <ChevronDown size={14}/></div></div>
        {query.isLoading?<LoadingBlock label="Loading campus resources"/>:query.isError?<div className="inline-error">Unable to load resources. Check that the API is running and try again.</div>:query.data?.items.length? <div className="resource-card-grid">{query.data.items.map((resource,index)=><ResourceCard resource={resource} index={index} key={resource.id}/>)}</div>:<EmptyState icon={<Package size={24}/>} title="No matching resources" description="Try changing the search term or removing one of the filters." action={<button className="button button-secondary button-sm" onClick={clearFilters}>Clear filters</button>}/>}
      </section>
    </div>
  </div>;
}
function ButtonLinkReset({onClear}:{onClear:()=>void}){return <div className="filter-reset-wrap"><button className="text-button" onClick={onClear}><X size={14}/> Clear filters</button></div>}
function ResourceCard({resource,index}:{resource:Resource;index:number}){
  const Icon=resource.type==='COMPUTER_LAB'||resource.type==='GPU_WORKSTATION'?Monitor:resource.type==='SPORTS_FACILITY'?Activity:resource.type==='PROJECTOR'?Projector:resource.type==='SEMINAR_HALL'||resource.type==='CLASSROOM'?Users:Package;
  return <Link to={`/resources/${resource.id}`} className="resource-card"><div className={`resource-card-art art-${(index%4)+1}`}><div className="resource-art-orb"/><div className="resource-art-icon"><Icon size={27}/></div><span className="resource-art-label">{titleCase(resource.type)}</span><span className="resource-art-open"><ArrowUpRight size={16}/></span></div><div className="resource-card-body"><div className="resource-card-title"><strong>{resource.name}</strong><StatusBadge status={resource.status}/></div><p>{resource.description || 'Campus resource available for approved reservations.'}</p><div className="resource-location"><Building2 size={14}/>{resource.building||'KNIT Campus'}{resource.room?` · ${resource.room}`:''}</div><div className="resource-card-meta"><span><Users size={14}/>{resource.capacity} capacity</span><span><CalendarClock size={14}/>{resource.slotMinutes} min slots</span></div><div className="resource-card-footer"><span className="mode-chip">{titleCase(resource.bookingMode)} booking</span><span className="resource-view-link">View details <ArrowRight size={14}/></span></div></div></Link>;
}
